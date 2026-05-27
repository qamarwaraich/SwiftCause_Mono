# SwiftCause Gift Aid + GASDS Design Pack

**Version:** v0.1 (draft)
**Date:** 26 May 2026
**Status:** DRAFT — pending reality audit. Sections are NEW spec material to be merged into System Design v7 (target Mon 1 June 2026) after the reality audit of v6 is complete.
**Owner:** `swiftcause-gift-aid-gasds-expert` (agent), Qamar (human reviewer)

## How to read this doc

This pack contains the SIX NEW spec sections drafted on 26 May 2026 following the compliance audit and the multi-building / 3-process / Model B decisions. These sections do NOT yet exist anywhere else in Drive.

They are held here so that:

- They exist in Drive (not just chat history)
- They are visible to the dev team and lawyer ahead of v7 publication
- They can be merged into v7 once the reality audit of v6 is complete (target Mon 1 June)

Until v7 ships, this pack + v6 together represent the full Gift Aid + GASDS design intent.

Once v7 ships, this pack is marked DEPRECATED and archived.

---

## §8.4 — Export File Format (R68 Gift Aid Schedule)

**Tag:** ASPIRATIONAL (to-be-built per Phase 1 P1-6)

The Gift Aid claim is submitted to HMRC via Charities Online using the R68 Gift Aid Schedule template. SwiftCause generates this file; the charity uploads it themselves through their HMRC Government Gateway login. SwiftCause is the software vendor, not the HMRC agent — see §28 (Charity Registration & Scheme Opt-In) for the responsibility line.

### Format requirements

- **File format:** OpenDocument Spreadsheet (.ods). CSV is rejected by HMRC Charities Online on upload.
- **Template:** `R68GAD_V1_00_0_EN.ods` — the tab name inside the file must match exactly. Renaming the tab causes rejection.
- **Date format:** DD/MM/YYYY (to be verified against the official template example row before the ODS migration ticket lands).
- **Header rows:**
  - Box 1 — earliest donation date in the claim period (required header field; auto-populated from the export pipeline)
  - Box 2 — previously over-claimed amount (default 0, editable by charity admin before download)
- **Row limit:** HMRC enforces a maximum of 1,000 rows per schedule file. If the export exceeds 1,000 rows, SwiftCause splits into multiple sequentially numbered files (Schedule 1 of N, Schedule 2 of N, etc.) for separate upload.

### Field requirements per row

- Title (max 4 characters)
- First name (max 35 characters, no internal spaces)
- Last name
- House number / name
- Postcode (UK format, space enforced — see §28.5 postcode lookup). Non-UK donors: substitute "X" per HMRC rules.
- Donation date (DD/MM/YYYY)
- Donation amount
- Sponsored event marker (where applicable)

### Row aggregation

- **Same-donor aggregation:** where one donor has multiple donations in the period, collapse to one row with summed amount and latest date.
- **Aggregated <£20 donors:** multiple donors each ≤£20 aggregated into a single anonymous grouped row (blank name/address). Group total must not exceed £1,000 per line.

### Remediation status

This subsection is NEW following the 26 May 2026 compliance audit. Current code produces CSV without Box 1/2 headers and no row split. Phase 1 item P1-6 migrates to this spec by 19 June 2026.

---

## §9 — GASDS (Gift Aid Small Donations Scheme) — REWRITE

**Tag:** DRIFTED + ASPIRATIONAL (replaces existing v6 §9 which is architecturally wrong)

GASDS is a separate HMRC scheme for small cash and contactless donations ≤£30 where no Gift Aid declaration is feasible. It works alongside Gift Aid but operates on a fundamentally different submission model from §8.

### Critical distinction from Gift Aid (R68)

Standard GASDS is **NOT a file submission**. HMRC Charities Online requires the charity treasurer to enter a single verified eligible total into the GASDS form. There is no donor-level schedule for standard GASDS, no CSV, no ODS, no upload.

SwiftCause's role for standard GASDS:

1. Calculate the verified eligible total for the tax year
2. Display it on the GASDS dashboard with the 10:1 cap status
3. Provide a per-location breakdown for the charity's records
4. Direct the charity treasurer to enter the figure manually in Charities Online

See §26 for the full verified-total architecture.

### Eligibility rules (HMRC)

A donation is eligible for GASDS if ALL of:

- ≤£30
- Cash or contactless card payment
- No Gift Aid declaration captured for that donation
- Not part of a sale, membership fee, or sponsored event
- Receiving charity is Gift Aid registered with HMRC

Ineligible donations are EXCLUDED from the eligible total, not flagged-and-included.

### The 10:1 ratio

GASDS claim in any tax year cannot exceed 10 times the Gift Aid claimed in the same tax year. Surfaced as dynamic calculation on the GASDS dashboard, not hardcoded.

Example: Charity claims £500 Gift Aid in 2026-27 → GASDS cap is £5,000 (not abstract £8k annual maximum).

The 10:1 ratio is a warning indicator, not a submission block (HMRC validates after the fact).

### Annual caps

- Standard GASDS: £8,000 of eligible donations per charity per tax year
- Community Buildings GASDS: additional £8,000 per qualifying community building per tax year — see §29
- Both subject to 10:1 ratio above

Charity with no community buildings has £8k standard cap. Charity with 4 qualifying community buildings: £8k standard + £32k community buildings = £40k total GASDS allowance.

### What replaces the old GASDS CSV export

Previous spec described a GASDS CSV export pipeline. Architecturally incorrect — HMRC does not accept a GASDS file. CSV export removed in Phase 1 (P1-7), replaced by verified-total dashboard in §26.

### Community buildings — see §29

Community Buildings GASDS is a SEPARATE submission process from standard GASDS. Unlike standard GASDS, it DOES use a file submission (R68CB schedule). See §29.

---

## §26 — GASDS Verified-Total Architecture (NEW)

**Tag:** ASPIRATIONAL (P1-7)

Architectural model that replaces the previous GASDS CSV export pipeline.

### Why verified-total, not a file

HMRC Charities Online does not accept a file submission for standard GASDS. Charity treasurer logs into Government Gateway, opens GASDS claim form, enters a single eligible total figure for the tax year. SwiftCause provides that figure accurately with supporting breakdown.

Risks of generating a GASDS submission file under SwiftCause's name:

1. HMRC may treat SwiftCause as an agent rather than software vendor — outside regulatory posture (see §28)
2. File format does not exist in HMRC's submission spec — cannot be uploaded

### Components

**Data layer** — Firestore donations collection (existing, see §6) with per-donation tagging:

- `eligibleForGASDS: bool` (derived at aggregation time, not write time — see Model B)
- `donatedAtLocation: string` (reference to Location id — required for per-building breakdown; sentinel `online_default` for online flows)
- `donatedAtEvent: string` (optional — required for community buildings, see §29)
- `taxYear: string` (e.g. "2026-27", derived per §8 rules)

**Calculation layer:**

- `calculateGasdsEligibleTotal(orgId, taxYear)`
- `calculateGasdsByLocation(orgId, taxYear)`
- 10:1 cap: `giftAidClaimedInSameTaxYear(orgId, taxYear) * 10`
- Eligibility filter applied at aggregation time, not write time

**Display layer** — GASDS Dashboard page (replaces GASDS export page):

- Shows: Gift Aid claimed this tax year, 10:1 cap, eligible GASDS donations, per-location breakdown, status (within / amber / over)
- No CSV / ODS export button for standard GASDS
- "Enter this figure into Charities Online" CTA prominent and copy-paste friendly
- Legal framing footer: "SwiftCause calculates your eligible GASDS total. You submit your own claim through HMRC Government Gateway. SwiftCause does not act as your HMRC agent."

### Acceptance criteria for Phase 1 P1-7

- GASDS page renders for a pilot test campaign
- Shows: Gift Aid claimed, 10:1 cap, eligible total, per-location breakdown
- Hardcoded £8k cap REMOVED from codebase
- Ineligible donations excluded from eligible total
- No CSV export button visible
- "Enter this figure into Charities Online" CTA present

---

## §27 — Phased Remediation Plan (NEW)

**Tag:** ASPIRATIONAL (live plan, evolves on PR merges)

Sequences the work required to bring implementation in line with the spec. Owner-assigned, effort-rated.

Reconciliation verdict from the 26 May audit: 12 SPEC-CORRECT/CODE-WRONG, 4 NEW (additive spec updates per §8.4, §9 rewrite, §26, §29), 0 require pre-existing spec rewrites.

### Phase 1 — Pilot blockers (PRs in review by 29 May, merged by 19 June)

| ID   | Action                                                      | Effort |
| ---- | ----------------------------------------------------------- | ------ |
| P1-1 | getTaxYear April 6 boundary fix + unify both helpers        | S      |
| P1-2 | Charity registered name in all 3 declaration text paths     | S      |
| P1-3 | Kiosk donationId write path + export-time guard             | M      |
| P1-4 | Block taxYear:"unknown" from export validator               | S      |
| P1-5 | normalisePostcode utility at write and export               | S      |
| P1-6 | CSV → ODS migration (R68GAD_V1_00_0_EN tab) — Gift Aid only | L      |
| P1-7 | GASDS redesign — verified-total display (per §26)           | L      |

### Phase 1.5 — Community Buildings data capture (PRs by 19 June)

Required for go-live IF charity intends to claim Community Buildings GASDS within the first tax year (see §29).

| ID     | Action                                                    | Effort |
| ------ | --------------------------------------------------------- | ------ |
| P1.5-1 | Per-Location community building flag + metadata model     | S      |
| P1.5-2 | Event tracking + per-event attendee count capture         | M      |
| P1.5-3 | Per-building/per-event donation tagging on kiosk flow     | M      |
| P1.5-4 | Charity admin onboarding UI: register buildings (cap 1-5) | M      |

R68CB ODS output engine deferred to Phase 2 — first community buildings claim not submittable until 2026-27 tax year closes (5 April 2027).

### Phase 2 — Pre-commercial (must land before first real R68 submission, target 31 July 2026)

| ID   | Action                                                     | Effort |
| ---- | ---------------------------------------------------------- | ------ |
| P2-1 | Box 1 / Box 2 header in ODS                                | M      |
| P2-2 | 1,000-row HMRC limit + batch splitting                     | M      |
| P2-3 | Same-donor row dedupe + aggregated <£20 donor logic        | L      |
| P2-4 | Non-UK donor "X" postcode handling                         | S      |
| P2-5 | Title (4 char) / first name (35 char no spaces) validation | S      |

### Phase 2 — Community Buildings R68CB (target Q1 2027, before first claim)

| ID     | Action                                                        | Effort |
| ------ | ------------------------------------------------------------- | ------ |
| P2-CB1 | R68CB ODS template generator (per-building schedule)          | M-L    |
| P2-CB2 | Eligibility status calculation (6 events × 10 attendees rule) | M      |
| P2-CB3 | Annual claim packaging (standard GASDS + R68CB)               | M      |

### Phase 3 — Post-commercial polish (no deadline)

Declaration cancellation state, declarationScope enum, donor email at declaration, donor town title-case, community buildings UI gating refinements, postcode regex hardening, sponsored event column logic.

---

## §28 — Charity Registration & Scheme Opt-In (NEW)

**Tag:** DRIFTED (tier model exists in System KB §3.4 but not in v6; needs to be promoted to spec)

### Principle

SwiftCause is a software vendor, not an HMRC agent. The platform does not register the charity with HMRC, does not file claims on the charity's behalf, and does not validate registration claims against any HMRC database (none exists for community buildings — see §29). All HMRC registration must already exist with the charity before any related SwiftCause feature is enabled.

### Tier model (carried over from System KB §3.4)

| Tier   | Description                                              | Conditions                                                             |
| ------ | -------------------------------------------------------- | ---------------------------------------------------------------------- |
| Tier 0 | Donations only                                           | NOT Gift Aid registered with HMRC, OR registration status "don't know" |
| Tier 1 | Donations + Gift Aid + standard GASDS                    | Gift Aid registered with HMRC                                          |
| Tier 2 | Tier 1 + per-building Community Buildings GASDS tracking | Tier 1 + at least one declared community building                      |

Tier set at charity signup, adjustable by charity admin or SwiftCause super admin.

GA registration is a tier setter, not a gate.

### Signup form fields (Charity Data Spec v1.1)

| Field | Description                                                                                      |
| ----- | ------------------------------------------------------------------------------------------------ |
| #11   | "Are you Gift Aid registered with HMRC?" — Yes / No / Don't know                                 |
| #12   | "HMRC charity reference" — required if #11 = Yes                                                 |
| #13   | "Date of Gift Aid registration with HMRC" — optional                                             |
| #14   | "Do you operate from one or more community buildings used for charitable activities?" — Yes / No |
| #15   | "How many community buildings?" — integer 1-5 if #14 = Yes (see §29 soft cap rationale)          |
| #16   | "For each building, name + address + freeholder/leaseholder/other"                               |

### Multi-building cap

SwiftCause supports **1–5 community buildings per charity at MVP**. Data model is N-agnostic at Firestore level but onboarding/admin UI enforces soft cap of 5. Charities requiring more contact SwiftCause support.

Rationale: most pilot-tier charities sit at 1–3. The first pilot charity is at the upper end with 4 buildings. Soft cap keeps UI clean without pagination patterns for edge cases.

### Conditional behaviour

| Feature                       | Enabled when                                         |
| ----------------------------- | ---------------------------------------------------- |
| Gift Aid declaration on kiosk | Tier ≥ 1                                             |
| Gift Aid R68 export           | Tier ≥ 1                                             |
| Standard GASDS dashboard      | Tier ≥ 1                                             |
| Per-building donation tagging | Tier 2                                               |
| Community buildings dashboard | Tier 2                                               |
| R68CB output (when built)     | Tier 2 + at least one building has hit 6 events × 10 |

### Donor-level opt-in is separate

Charity-level opt-in (above) is distinct from donor-level Gift Aid declaration (donor ticking the declaration box). Both must be present for a Gift Aid claim to apply.

### §28.5 — Donor Address Capture (postcode-first lookup)

All donor address capture flows use postcode-first lookup pattern:

- MVP: postcodes.io free API for format + existence validation
- Phase 2: GetAddress.io paid API for postcode → address list

Donor experience: type-postcode, pick-address, auto-fill. Manual entry remains available as fallback. Postcodes normalised to UK format with space at write path. Non-UK donors substitute "X" per HMRC R68 rules.

### §28.6 — Declaration Capture Patterns by Flow

Magic link is a KIOSK-ONLY mechanism. Not used for online donations.

| Flow                          | Declaration capture                                                                     | Magic link?               |
| ----------------------------- | --------------------------------------------------------------------------------------- | ------------------------- |
| Kiosk anonymous               | None — donor declines/skips                                                             | No                        |
| Kiosk with email              | Magic link emailed → donor completes inline form later via browser                      | Yes (only legitimate use) |
| Online one-off                | Inline at payment time, alongside donation amount; postcode lookup makes form ~3 fields | No                        |
| Online recurring/subscription | Account-first at subscription setup; enduring declaration covers all future payments    | No                        |

Recurring/subscription is currently parked pending incorporation. When unparked, recurring sets up enduring declaration once.

---

## §29 — Community Buildings GASDS (R68CB) (NEW)

**Tag:** ASPIRATIONAL (Phase 1.5 data capture only by 19 June; Phase 2 output engine target Q1 2027)

The third HMRC submission process — separate from standard Gift Aid (§8) and standard GASDS (§9).

### What it is

Community Buildings GASDS allows a Gift Aid registered charity to claim an additional £8,000 of GASDS allowance PER qualifying community building per tax year, on top of the £8,000 standard GASDS cap.

Worked example: A charity with 4 buildings → £8k standard + £32k community buildings = £40k total GASDS allowance for the tax year (subject to 10:1 ratio with Gift Aid).

### Eligibility rules (HMRC)

A building qualifies as a community building for a given tax year if ALL of:

1. **Ownership** — charity owns or leases the building (or has equivalent long-term access). Pure casual use of someone else's building does not qualify.
2. **Activity threshold** — 6 or more charitable events at the building during the tax year, with at least 10 people present at each event.
3. **Eligible donations** — small donations (≤£30, cash or contactless, no Gift Aid declaration) collected during those events.
4. **Charity is Gift Aid registered with HMRC** — Tier ≥ 1.

There is **NO separate HMRC registration step** for community buildings. Self-assessed at claim time on R68CB schedule. HMRC may enquire post-claim; charity must keep evidence.

### Submission process — different from §9

Unlike standard GASDS (manual total), Community Buildings GASDS IS a file submission:

- Template: R68CB schedule (separate from R68GAD)
- One row per qualifying building with eligible total
- ODS format (verify exact template name with HMRC ahead of build)
- Submitted alongside or after standard GASDS claim

### Data model

**Per-Location additions:**

- `isCommunityBuilding: bool`
- `freeholdLeaseholdOrOther: enum`
- `firstQualifyingYear: tax year string`

**Per-Event additions:**

- `eventLocationId: string`
- `attendeeCount: integer`
- `eventDate: date`
- `isQualifyingEvent: bool` (derived: attendeeCount ≥ 10 AND eligible donations collected)

**Per-Donation additions (also in §26):**

- `donatedAtLocation: string`
- `donatedAtEvent: string` (required for community buildings)

### §29.3 — Campaign Building Affinity

Campaigns declare their building affinity:

| Field                 | Values                                  | Meaning                                          |
| --------------------- | --------------------------------------- | ------------------------------------------------ |
| `buildingAffinity`    | `bound` / `multi-building` / `agnostic` | How this campaign relates to a physical building |
| `boundLocationId`     | Location ID or null                     | Required if `bound`                              |
| `eligibleLocationIds` | array or null                           | Required if `multi-building`                     |

Donation-write logic per campaign type:

| Campaign type   | Where `donatedAtLocation` comes from            |
| --------------- | ----------------------------------------------- |
| Bound           | Auto-set to `boundLocationId`                   |
| Multi-building  | Set at donation time from `eligibleLocationIds` |
| Agnostic        | Set to sentinel `online_default` Location       |
| Sponsored event | Set to sentinel `sponsored_event` Location      |

### Eligibility status display (Phase 1.5 deliverable)

Community buildings dashboard shows per building per tax year:

- Qualifying events so far (e.g. "4 of 6")
- Eligible donations (£total)
- Building cap (10:1 derived)
- Status (Not yet qualified / Eligible for R68CB claim)
- Submission availability note ("R68CB submittable from 6 April 2027 once tax year 2026-27 closes")

### What's built when

**Phase 1.5 (target 19 June 2026):**

- Per-Location community building flag + metadata
- Event entity with location + attendee count + date
- Per-building / per-event donation tagging on kiosk flow
- Charity admin onboarding UI (register 1-5 buildings)
- Community buildings dashboard (status display, no submission output)

**Phase 2 (target Q1 2027, before first claim):**

- R68CB ODS template generator
- Per-building eligibility status calculation
- Annual claim packaging combining standard GASDS + R68CB

### Verification with charity

Before enabling Tier 2 for a charity, charity admin must:

1. Self-declare each building is owned/leased by the charity
2. Self-declare each building hosts qualifying charitable activities
3. Confirm understanding that HMRC may enquire and they must keep evidence

SwiftCause does not verify any of these against external sources (none exist). Tier 2 onboarding surfaces single confirmation screen with HMRC rules summarised + signed checkbox.

---

## Compliance Guide R68 §5 — additional checklist items (to be added to Compliance Guide v2)

**Tag:** ASPIRATIONAL (planned for Compliance Guide v2, target Mon 1 June)

```
- [ ] Export file format is ODS (.ods), NOT CSV — HMRC Charities Online rejects CSV on upload
- [ ] Tab name inside the ODS file is exactly `R68GAD_V1_00_0_EN` — renaming causes rejection
- [ ] Box 1 (earliest donation date in claim period) populated in header
- [ ] Box 2 (previously over-claimed amount) populated in header — default 0, editable
- [ ] Row count per file ≤ 1,000 — if exceeded, split into sequentially numbered files
- [ ] Date format DD/MM/YYYY across all rows (verify against R68GAD_V1_00_0_EN.ods template)
- [ ] Postcodes normalised: UK format with space; non-UK donors use "X"
- [ ] Title field ≤ 4 chars; first name ≤ 35 chars with no internal spaces
- [ ] Same-donor multiple donations collapsed into single summed row
- [ ] Sub-£20 donors aggregated into anonymous grouped rows (total ≤ £1,000 per line)
- [ ] No declaration with taxYear="unknown" included in export
- [ ] Standard GASDS claim is a MANUAL TOTAL in Charities Online — no file generated by SwiftCause
- [ ] Community Buildings GASDS (R68CB) is a SEPARATE submission — see §29 of System Design v7
- [ ] SwiftCause is software vendor only — charity submits all claims via own HMRC Government Gateway login
```

---

## Next steps

1. **Reality audit of v6** — joint sessions between the audit author and the `swiftcause-gift-aid-gasds-expert` agent, two sessions (~4 hours total)
2. **Merge this Design Pack content into v7** — agent produces v7 from audited v6 + these sections (~1 hour)
3. **Compliance Guide v2 published** — agent appends the R68 §5 checklist to Compliance Guide v1 (~30 min)
4. **Mark this Design Pack as DEPRECATED** once v7 ships — keep for audit trail

---

## What's NOT in this pack

- The reality audit of v6 itself (different deliverable — see Documentation Management Plan §4 Amendment 4 for procedure)
- Operational docs (Daily Summary, Risk Dashboard) — separate workstream
- Lawyer-facing docs (Legal Brief) — separate workstream
- Charity-facing docs (submission runbooks, onboarding flows) — Phase 2 deliverables

This pack is the design content only.
