# SwiftCause Gift Aid + GASDS — Documentation Management Plan

**Date:** 26 May 2026 (consolidated v1.0 + v1.1 + v1.2)
**Owner:** Qamar (with named per-doc owners below)
**Purpose:** This plan wraps around all the existing Gift Aid + GASDS documentation. It defines what exists, which doc is authoritative for what, who owns each, when each is updated, and how documentation flows from pre-pilot (now) through the 22 June 2026 pilot, through the first real R68 submission (target Q3 2026), and into ongoing operation.

The principle: spec describes the destination, audit describes the gap, operational docs describe the daily reality. Don't conflate. Each doc has one job.

---

## 1. Source-of-truth designations

For any question, this is which doc to consult. There is exactly ONE source of truth per topic.

| Topic                                               | Authoritative doc                                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------------------------- |
| End-to-end system architecture for Gift Aid + GASDS | System Design v7 (when published) — v6 until then                                     |
| HMRC R68 / R68CB compliance checklist               | Compliance Guide v2 (when published) — v1 until then                                  |
| Code-vs-spec gap analysis                           | The compliance audit doc (point-in-time, 26 May) — supersedes earlier analyses        |
| Current pilot readiness state                       | Daily Summary doc (refresh daily through 22 June)                                     |
| Legal posture and lawyer scope                      | Legal Brief (held in Drive, not in this repo)                                         |
| Phased remediation roadmap                          | System Design v7 §27 (when published) — until then, the Design Pack + Definitive Plan |
| Per-charity opt-in tier model                       | System Design v7 §28 (when published) — until then, System KB §3.4                    |
| Community Buildings GASDS architecture              | System Design v7 §29 (when published) — until then, the Design Pack + Definitive Plan |
| What was in scope at pilot go-live                  | Daily Summary "demo dependency map" section, frozen the day before pilot              |

The Compliance Blueprint, older "Gift Aid compliance" doc, and the GiftAid_Analysis_2026-04-13 doc are NOT source of truth. Archive them in an `/Archive` subfolder after v7 + Compliance Guide v2 land.

---

## 2. End-to-end documentation lifecycle

Five lifecycle stages. Each has owners, deliverables, and update cadence.

### Stage 1 — Pre-pilot (NOW through 22 June 2026)

Purpose: lock the design, build to it, prepare lawyer + commercial framing.

| Deliverable                                              | Owner                                           | Due                                |
| -------------------------------------------------------- | ----------------------------------------------- | ---------------------------------- |
| System Design v7 (all 6 new sections)                    | Qamar drafts, audit author validates            | Mon 1 June                         |
| Compliance Guide v2 (R68 §5 expansion)                   | Qamar drafts, audit author validates            | Mon 1 June                         |
| Lawyer engagement signed (5 deliverables in Legal Brief) | Qamar                                           | By 5 June                          |
| Pilot charity 4-building questionnaire answered          | Qamar to send, pilot charity contact to respond | Send by 28 May, response by 31 May |
| Phase 1.5 charity onboarding UI spec                     | Audit author drafts inside §28                  | Within v7                          |
| Daily Summary doc refresh                                | Qamar (or daily-briefing agent)                 | Daily through 22 June              |
| Demo dependency map FROZEN                               | Qamar                                           | Day before pilot                   |

### Stage 2 — Pilot (22 June 2026 + 48 hours)

Purpose: capture pilot evidence, document anything that breaks or surprises.

| Deliverable                                     | Owner                               | Due                       |
| ----------------------------------------------- | ----------------------------------- | ------------------------- |
| Pre-demo dry run results doc                    | E2E owner                           | Day before pilot          |
| Demo day capture log (what worked, what didn't) | Qamar (real-time notes during demo) | Pilot day                 |
| Post-pilot 48h retro doc                        | Qamar + audit author                | 48h after pilot           |
| Any spec deviations discovered → v7.1 amendment | Qamar                               | As discovered, within 48h |

### Stage 3 — Post-pilot, pre-first-submission (Jul 2026)

Purpose: build R68 ODS output + GASDS verified-total + community buildings data capture refinements. Lawyer Gate 2 sign-off.

| Deliverable                                                                    | Owner                              | Due         |
| ------------------------------------------------------------------------------ | ---------------------------------- | ----------- |
| R68 ODS test output validated against HMRC template                            | Audit author                       | By 15 July  |
| Lawyer Gate 2 sign-off on R68 format + claim process                           | Qamar                              | By 25 July  |
| Phase 2 spec additions for ODS / Box 1-2 / 1000-row / same-donor dedupe — v7.2 | Audit author drafts, Qamar reviews | By 31 July  |
| Daily Summary doc moves to Weekly Summary                                      | Qamar                              | From 1 July |

### Stage 4 — First R68 submission (target Q3 2026 — depends on pilot charity Gift Aid cycle)

Purpose: support charity through first real claim. Lawyer Gate 3 sign-off after success.

| Deliverable                                             | Owner                     | Due                               |
| ------------------------------------------------------- | ------------------------- | --------------------------------- |
| Charity submission runbook (step-by-step for treasurer) | Qamar + audit author      | Pre-submission                    |
| Submission watch log (track HMRC response)              | Charity treasurer + Qamar | During submission cycle           |
| Lawyer Gate 3 sign-off memo                             | Qamar                     | After successful submission       |
| Post-submission retro + spec v7.3 amendments            | Qamar                     | Within 14 days of HMRC acceptance |

### Stage 5 — Ongoing operation (post-first-claim + first R68CB claim Apr 2027)

| Deliverable                                      | Owner        | Cadence                                                      |
| ------------------------------------------------ | ------------ | ------------------------------------------------------------ |
| System Design refresh (v8, v9...)                | Qamar        | Quarterly                                                    |
| Compliance Guide refresh                         | Qamar        | Each HMRC tax year change (April) + ad-hoc when rules change |
| Charity-specific onboarding runbooks             | Operations   | Per new charity                                              |
| R68CB output engine validated (Phase 2 CB)       | Audit author | Pre Apr 2027 first community buildings claim                 |
| Annual compliance audit (external lawyer review) | Qamar        | Annually, target April                                       |

---

## 3. Documentation governance

### Doc ownership rules

1. **Every doc has one owner.** Owner is the only person who edits. Others may comment, not edit.
2. **Spec docs (v7, Compliance Guide v2)** owner = Qamar. Validation by the audit author (technical) and the law firm (compliance).
3. **Operational docs (Daily Summary, Weekly Summary)** owner = whoever runs the daily/weekly cycle.
4. **Lawyer-facing docs (Legal Brief, gate sign-off memos)** owner = Qamar, drafted with the law firm.
5. **Audit docs** owner = the auditor. Becomes a remediation tracker once accepted.

### Update triggers (when a doc MUST be updated)

| Trigger                                                     | Doc to update                                                          | Within                      |
| ----------------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------- |
| HMRC rules change (rare but possible — Spring Budget, etc.) | Compliance Guide → bump version                                        | 7 days of HMRC announcement |
| Code change that touches the GA / GASDS write path          | System Design (if architectural)                                       | Same week as the PR         |
| Audit finding accepted                                      | System Design (if SPEC-WRONG) or audit becomes tracker (if CODE-WRONG) | Same day decision is made   |
| Pilot deviation discovered                                  | Daily Summary + v7 amendment if material                               | Within 48h                  |
| Charity onboarding state change                             | Daily Summary                                                          | Daily                       |
| Lawyer gate sign-off                                        | Legal Brief amendment + gate memo                                      | At time of sign-off         |
| New charity tier rolled out                                 | System Design §28 + onboarding runbook                                 | Same week                   |

### Sharing rules

| Doc class                               | Default sharing                                                                                           |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Specs (System Design, Compliance Guide) | Read access for dev team + lawyer; comment access for Qamar + named reviewers; edit access for Qamar only |
| Audit docs                              | Read access for dev team + Qamar                                                                          |
| Operational docs                        | Read access for dev team + Qamar                                                                          |
| Lawyer-facing docs                      | Read access for Qamar + law firm only — NOT shared with dev team or charities                             |
| Charity-specific runbooks               | Read access for that charity + Qamar — not shared cross-charity                                           |

---

## 4. Amendment 4 — Reality Audit Precondition

### The rule

**Before any spec doc is treated as authoritative, it must pass a reality audit by the agent owner against current code.** Sections that fail are tagged as DRIFTED, ASPIRATIONAL, or UNKNOWN until reconciled.

### Why this exists

The 26 May findings prove that v6 is a hybrid:

- 12 audit findings are SPEC-CORRECT/CODE-WRONG → drifted code
- 4 audit findings are NEW (not in spec) → spec missing reality
- Online donation flow step sequence is UNKNOWN per the grounded agent → silent
- Recurring/subscription described in v6 but currently parked → aspirational

A developer reading v6 cannot tell which is which. The result is the audit findings we just got. Reality audit precondition prevents this from recurring.

### Tag scheme

Every section of every spec doc carries one of five tags, visible at the top of the section:

| Tag                   | Meaning                                                        | Action implied                                             |
| --------------------- | -------------------------------------------------------------- | ---------------------------------------------------------- |
| **CONFIRMED CURRENT** | Verified by agent owner against current code, no gap           | None — section is reliable                                 |
| **DRIFTED**           | Spec says X, code does Y. Gap named.                           | Either fix code (preferred) or amend spec to match reality |
| **ASPIRATIONAL**      | Planned, not built. Will become CONFIRMED CURRENT after build. | Do NOT cite as current state in lawyer/charity docs        |
| **UNKNOWN**           | No source confirms or denies. Agent owner could not verify.    | Investigate before next refresh                            |
| **DEPRECATED**        | Was real, now removed. Kept for audit trail.                   | Move to /Archive after 90 days                             |

### Cadence

- Initial reality audit of v6 → produces v7 (replaces v6 as canonical)
- Re-audit triggered on:
  - Any PR that touches GA/GASDS write path code
  - Quarterly scheduled (1st Monday of Jan/Apr/Jul/Oct)
  - On lawyer Gate review (Gates 1, 2, 3)
- Re-audit output: an updated tag on each affected section + a changelog entry

### Authority

Reality audit is the JOINT work of:

- **Agent owner of the spec** (currently `swiftcause-gift-aid-gasds-expert` for v6/v7)
- **Code authority** (the audit author + the core GA code owner)

### Reality Audit Procedure — runnable spec

For each section of v6:

1. **Read the section in v6.**
2. **Check the corresponding code area.** Identify the file + function references.
3. **For each significant claim in the section, evaluate:**
   - Does the code do this? (CONFIRMED CURRENT)
   - Does the code do something different? (DRIFTED — name the gap)
   - Does the code not yet implement this? (ASPIRATIONAL)
   - Is there no code/test/log evidence either way? (UNKNOWN)
   - Was this implemented once and removed? (DEPRECATED)
4. **Apply the tag in v7 at the top of that section.**
5. **For DRIFTED tags, add a 1-line "Gap" note** explaining what code does instead, with file:line reference.
6. **For UNKNOWN tags, add a 1-line "To investigate" note** with what would need to be checked.
7. **For ASPIRATIONAL tags, add a 1-line "Status" note** explaining what's blocking the build.

---

## 5. Amendment 1 — Agent ownership matrix

Each doc has TWO owners:

- **Agent owner** — runs the updates, refreshes daily where applicable, drafts changes when triggers fire
- **Human reviewer** — approves changes, signs off, accountable for accuracy

| Doc                                       | Agent owner                                                                      | Human reviewer       |
| ----------------------------------------- | -------------------------------------------------------------------------------- | -------------------- |
| System Design v7 (master spec)            | `swiftcause-gift-aid-gasds-expert`                                               | Qamar                |
| Compliance Guide v2 (HMRC checklist)      | `swiftcause-gift-aid-gasds-expert`                                               | Qamar                |
| Compliance audit (remediation tracker)    | `swiftcause-gift-aid-gasds-expert`                                               | Audit author + Qamar |
| PM Definitive Plan                        | `swiftcause-product-manager`                                                     | Qamar                |
| Daily Summary                             | `swiftcause-daily-briefing` (refresh) + `swiftcause-product-manager` (synthesis) | Qamar                |
| Go-Live Readiness                         | `swiftcause-go-live-tracker`                                                     | Qamar                |
| Legal Brief                               | `swiftcause-stripe-compliance` + `swiftcause-operations-lead`                    | Qamar + law firm     |
| Documentation Management Plan (this doc)  | `swiftcause-product-manager`                                                     | Qamar                |
| Charity onboarding runbooks (per charity) | `swiftcause-charity-onboarding`                                                  | Qamar                |
| Faith sector docs (post go-live)          | `swiftcause-faith-sector-roadmap`                                                | Qamar                |
| Sales / commercial docs                   | `swiftcause-sales-lead`                                                          | Qamar                |
| Board pack (monthly)                      | `swiftcause-board-pack-author`                                                   | Qamar                |

### Operational rule

A doc is "current" only if its agent owner has refreshed it within its defined cadence. If the agent owner hasn't run within cadence, the doc is marked `[STALE — last refresh DD MMM HH:MM]` at the top until refreshed.

---

## 6. Amendment 2 — Risk Dashboard at top of every summary refresh

### Four risk lenses

| Lens           | What it measures                                                                                                |
| -------------- | --------------------------------------------------------------------------------------------------------------- |
| **Dev**        | PR throughput, blocker count, Phase 1 burndown, capacity, technical debt                                        |
| **Sales**      | Pilot charity engagement state, ICP pipeline progression, lawyer engagement progress, marketing content state   |
| **Process**    | Companies House, KYC handoff readiness, GDPR data residency, security debt rotation, HMRC charity prerequisites |
| **Competitor** | Pricing/feature moves, public news, market share signals                                                        |

### Risk Dashboard card format

To appear at the very top of every Daily Summary refresh.

```
═══════════════════════════════════════════════════════════════
  RISK DASHBOARD — Refreshed [DD MMM HH:MM BST]
═══════════════════════════════════════════════════════════════

  Lens       │ Level  │ Trend │ Driver                                │ Owner       │ Next action
  ───────────┼────────┼───────┼───────────────────────────────────────┼─────────────┼──────────────────────
  Dev        │ AMBER  │  ↓    │ Capacity constraint                    │ [owner]     │ Land PR by EOD
  Sales      │ AMBER  │  →    │ Pilot charity 4-building Q outstanding │ Qamar       │ Chase this week
  Process    │ RED    │  →    │ Companies House status                 │ [owner]     │ Phone call this week
  Competitor │ GREEN  │  →    │ No material moves this week            │ Sales agent │ Weekly refresh

  OVERALL: AMBER (Process driving)
═══════════════════════════════════════════════════════════════
```

### Risk level definitions

- **GREEN** — on track, no action needed today
- **AMBER** — action needed within 7 days; if no action, drops to RED
- **RED** — action needed within 24-48h; if no action, pilot date moves OR commercial posture compromised

### Trend definitions

- **↑** improving since last refresh
- **→** flat since last refresh
- **↓** worsening since last refresh

---

## 7. Amendment 3 — Multi-refresh summary cadence

### Four scheduled refreshes per day

| Refresh    | Time      | Purpose                                                  | Agent driving                                              |
| ---------- | --------- | -------------------------------------------------------- | ---------------------------------------------------------- |
| **AM**     | 08:00 BST | Overnight + day-ahead planning.                          | `swiftcause-daily-briefing` → `swiftcause-product-manager` |
| **Midday** | 13:00 BST | Slack pulse + PR activity check. Risk Dashboard refresh. | `swiftcause-daily-briefing`                                |
| **EOD**    | 18:00 BST | Day's results + tomorrow's prep.                         | `swiftcause-product-manager`                               |
| **Late**   | 22:00 BST | Quiet check — async activity catch-up.                   | `swiftcause-daily-briefing` (light)                        |

Each refresh produces an updated Risk Dashboard at the top. Body content varies by refresh purpose.

### Event-triggered refreshes (additional to scheduled)

| Event                                        | Refresh action                                                       |
| -------------------------------------------- | -------------------------------------------------------------------- |
| PR merged to main                            | Phase 1/2/3 tracker update + Risk Dashboard Dev lens refresh         |
| Slack mention of Qamar in `#charity_project` | Immediate alert + add to next refresh                                |
| Lawyer response received                     | Legal Brief update + Risk Dashboard Sales lens refresh               |
| Companies House update                       | Immediate Risk Dashboard Process lens refresh + Daily Summary insert |
| HMRC rule change announced (rare)            | Compliance Guide v-bump + Risk Dashboard refresh on all lenses       |
| Pilot charity replies                        | Sales + Charity Onboarding refresh + pilot readiness update          |
| Competitor news                              | Risk Dashboard Competitor lens refresh + Sales doc update            |

### Cadence by lifecycle stage

| Lifecycle stage                 | Refresh frequency                                              |
| ------------------------------- | -------------------------------------------------------------- |
| Pre-pilot (NOW through 22 June) | 4 scheduled + event-triggered (high cadence)                   |
| Pilot week (16-22 June)         | 4 scheduled + event-triggered + 12:00 emergency refresh option |
| Pilot day (22 June)             | Hourly refreshes from 09:00 to 18:00                           |
| Post-pilot 48h (23-24 June)     | 4 scheduled + event-triggered (retro priority)                 |
| Post-pilot → first submission   | Drop to 2 daily (AM + EOD)                                     |
| Ongoing operation               | 1 daily (EOD) + weekly Monday morning planning refresh         |

---

## 8. Doc relationships at a glance

System Design v7 is the centre. Everything else either flows INTO it (audits, decisions) or OUT of it (operational docs, runbooks).

```
                  HMRC rules / official guidance
                              │
                              ▼
              ┌──────────────────────────────┐
              │  Compliance Guide v2         │ ◄──── annual external lawyer review
              │  (HMRC checklist)            │
              └──────────────┬───────────────┘
                             │ informs
                             ▼
              ┌──────────────────────────────┐
              │  System Design v7            │ ◄──── compliance audit (input)
              │  (master technical spec)     │ ◄──── Pilot deviations (input)
              └──┬────────────────────────┬──┘
                 │ informs                │ informs
                 ▼                        ▼
   ┌─────────────────────┐    ┌──────────────────────┐
   │  Code / PRs / Tests │    │  Operational docs    │
   │  (implementation)   │    │  Daily Summary       │
   └─────────────────────┘    │  Weekly Summary      │
                              │  Runbooks            │
                              │  Demo dependency map │
                              └──────────────────────┘
                                          │
                                          ▼
                          ┌──────────────────────────────┐
                          │  Lawyer-facing               │
                          │  Legal Brief                 │
                          │  Gate sign-off memos         │
                          └──────────────────────────────┘
                                          │
                                          ▼
                          ┌──────────────────────────────┐
                          │  Charity-facing              │
                          │  Submission runbook          │
                          │  Onboarding flow             │
                          └──────────────────────────────┘
```

---

## 9. Why this matters

Three things go wrong without this plan:

1. **Team builds against the wrong doc.** Without source-of-truth designation, developers default to whichever doc they opened last.
2. **Lawyer reviews stale material.** Without owner + sharing rules, the law firm could review Compliance Guide v1 in week one and the team ships against v2 in week three. Gate sign-off becomes invalid.
3. **Pilot deviations get lost.** Without a 48h amendment rule for v7, anything that breaks at pilot is fixed in code but never reflected in the spec — meaning the next charity onboards against an inaccurate description.

This plan exists to prevent those three failure modes.
