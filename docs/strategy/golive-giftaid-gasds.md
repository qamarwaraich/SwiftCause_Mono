# SwiftCause Go-Live Readiness: Gift Aid + GASDS

22 June 2026 Pilot
Status as of: 26 May 2026
Prepared by: Qamar Waraich, SwiftCause

---

## 1. Purpose

This document captures the Gift Aid and GASDS (Gift Aid Small Donations Scheme) go-live state for the 22 June 2026 pilot. It defines what is built, what is currently being built, what depends on the charity versus SwiftCause, and the sign-off cadence required before, during, and after the pilot. It is intended for the SwiftCause development team and pilot charity leadership and supersedes informal decisions captured in conversation. Nothing in this document constitutes tax or legal advice.

---

## 2. The 3-process HMRC model

SwiftCause supports three distinct HMRC submission processes. These are not variants of each other — they are separate processes with separate file formats, separate submission flows, and separate regulatory eligibility requirements.

| Process                           | Submission method                       | File format                                                                         | SwiftCause role                                                                   | Charity role                                                                        |
| --------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Gift Aid (R68)                    | File upload to Charities Online         | ODS file — tab `R68GAD_V1_00_0_EN`                                                  | Generate the R68 ODS file; charity downloads it from the SwiftCause platform      | Charity logs in to Government Gateway and submits the file to HMRC                  |
| Standard GASDS                    | Manual figure entry in Charities Online | No file — charity types a total                                                     | Calculate and display the verified eligible GASDS total in the platform dashboard | Charity reads the figure from SwiftCause and enters it manually in Charities Online |
| Community Buildings GASDS (R68CB) | File upload to Charities Online         | ODS file — R68CB template (format to be confirmed with HMRC ahead of Phase 2 build) | Generate the per-building schedule ODS file; charity downloads it                 | Charity logs in to Government Gateway and submits the R68CB file to HMRC            |

**Critical framing:** SwiftCause is a software vendor. The charity is the HMRC-registered entity and the party responsible for all submissions to HMRC. SwiftCause does not act as, and must never be described as acting as, an HMRC tax agent or claims agent.

---

## 3. Charity opt-in model (Tier 0 / 1 / 2)

Charities onboard to one of three tiers. Tier selection is captured at onboarding via fields 11 through 16 of the Charity Data Spec v1.1 and can be upgraded by contacting support.

### Tier 0 — Donations only

The charity accepts donations through SwiftCause but is not registered with HMRC for Gift Aid and does not use any HMRC claim processes. No Gift Aid declaration prompts are shown to donors. No GASDS tracking occurs.

### Tier 1 — Gift Aid + Standard GASDS

The charity is HMRC Gift Aid registered. SwiftCause prompts eligible donors for Gift Aid declarations, tracks declaration status per donation, and calculates the verified standard GASDS total (donations of 30 pounds or less, cash or contactless, no Gift Aid declaration, not a sale, membership fee, or sponsored event). The GASDS total is displayed in the admin dashboard for manual entry by the charity in Charities Online.

### Tier 2 — Tier 1 plus Community Buildings GASDS

The charity qualifies for Community Buildings GASDS tracking (per-building event and attendance tracking) in addition to all Tier 1 functionality. SwiftCause tags each qualifying donation to a building, tracks qualifying events (minimum 6 per tax year per building) and attendance (minimum 10 per event), and generates the R68CB ODS file for charity download and submission.

**Multi-building cap at MVP:** 1 to 5 buildings per charity. This is a soft cap — charities needing more than 5 buildings contact SwiftCause support to lift it. The first pilot charity (4 buildings) is within the MVP cap.

---

## 4. Per-record tracking requirement (26 May refinement)

Agreed on 26 May 2026: every donation record must carry the following fields at the point of capture. These are not post-processing tags — they are written at transaction time.

| Field                  | Purpose                                                                                                                                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Location ID            | Identifies which building the donation was collected at. Required for Community Buildings GASDS per-building allocation and R68CB generation.                                                                         |
| Event ID               | Links the donation to a specific qualifying event. Used to verify the 6-events and 10-attendees-per-event threshold for Community Buildings GASDS eligibility.                                                        |
| Gift Aid status        | Three states: declaration captured / not captured / opt-out. Drives R68 inclusion and GASDS eligibility (a donation with a declaration is excluded from GASDS).                                                       |
| GASDS eligibility flag | Derived field. True if: donation is 30 pounds or less, collected by cash or contactless, Gift Aid status is "not captured", and donation category is not a sale, membership fee, or sponsored event. False otherwise. |
| Tax year               | Assigned at capture using the UK tax year boundary (6 April to 5 April). Required for correct R68 box totals, GASDS annual caps, and the 10:1 ratio calculation across tax years.                                     |

---

## 5. Pilot demo dependency map — 22 June 2026

### MUST work for the 22 June demo:

| Item                                                                                                                              | Deadline             |
| --------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| P1-1 through P1-5 (core donation capture, Gift Aid declaration flow, GASDS eligibility flag, per-record tagging, admin dashboard) | PRs by Friday 29 May |
| Phase 1.5 — per-building tagging on kiosk                                                                                         | 22 June              |
| Phase 1.5 — event tracking (Event ID, attendee count)                                                                             | 22 June              |
| Phase 1.5 — admin onboarding UI for 1-5 buildings                                                                                 | 22 June              |
| Phase 1.5 — verified GASDS total display in dashboard                                                                             | 22 June              |

### Does NOT need to work for the 22 June demo (Phase 2 — deferred):

| Item                                                      | Reason deferral is safe                                                                                                                                                     |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R68 ODS output engine (Gift Aid file generation)          | First real Gift Aid claim submission is weeks to months after the pilot. The data collection must be correct from day one, but the output file has runway.                  |
| R68CB ODS output engine (Community Buildings file)        | The first Community Buildings GASDS claim can only be submitted after the 2026-27 tax year closes (April 2027 at the earliest). Phase 2 build has over 10 months of runway. |
| Box 1 / Box 2 total calculation and 1,000-row split logic | Dependent on R68 engine. Same runway applies.                                                                                                                               |

The deferral logic is deliberate. The regulatory clock on output file submission does not start until the tax year closes. Data capture accuracy, however, starts from the first donation. Phase 1 and Phase 1.5 must be correct. Phase 2 can be built properly without pilot pressure.

---

## 6. Pilot charity specifics

Facts confirmed:

- 4 community buildings (2 currently active for collections, 2 coming online during the pilot period)
- HMRC Gift Aid registered since 2004 — qualifying period requirement for GASDS is satisfied
- No HMRC pre-registration step exists for Community Buildings GASDS — eligibility is self-assessed at claim time and declared on the R68CB submission

GASDS allowance potential (subject to 10:1 ratio being met):

- Standard GASDS cap: 8,000 pounds per tax year
- Community Buildings GASDS cap: up to 8,000 pounds per building per tax year (4 buildings = up to 32,000 pounds)
- Combined potential: up to 40,000 pounds per tax year in GASDS top-ups, before the 10:1 ratio constraint

The 10:1 ratio: for every 1 pound of GASDS claimed, the charity must have made successful Gift Aid claims of at least 10 pence (i.e., Gift Aid claimed must be at least 10% of the GASDS claim value in the same tax year). Given the pilot charity's established Gift Aid history, the 10:1 ratio is expected to be met comfortably, but SwiftCause must surface the ratio forecast in the admin dashboard so the charity can verify before submitting.

Pre-pilot questions to the pilot charity contact — required before Phase 1.5 onboarding:

For each of the 4 buildings, confirm:
(a) Does the charity own or lease the building? (Community Buildings GASDS requires the charity to own or lease the premises.)
(b) How many qualifying events are expected per tax year at this building? (Minimum 6 required for GASDS eligibility.)
(c) What is the expected attendance per event? (Minimum 10 attendees required per qualifying event.)

These are self-assessed eligibility criteria. SwiftCause will record the answers as part of the building onboarding data, but the charity is responsible for the accuracy of the claim.

---

## 7. Test + sign-off cadence

Three gates. Each gate has a different set of sign-off parties and a different scope.

### Gate 1 — Pre-22 June (dev team + lawyer)

Triggered: when Phase 1 and Phase 1.5 features are code-complete and deployed to staging.

Dev team confirms:

- Gift Aid declaration capture works end-to-end across all 3 write paths (kiosk, online, admin entry)
- Per-building tagging is functional and Location ID is written correctly on each record
- Event ID is captured and links correctly to attendance records
- Verified GASDS total display renders correctly in the admin dashboard and uses the correct eligibility logic

Lawyer confirms:

- Gift Aid declaration wording in all 3 write paths is legally valid under HMRC requirements (donor name, home address, taxpayer confirmation statement)

Gate 1 is the go/no-go gate for the 22 June pilot. If dev sign-off or lawyer sign-off is not complete, the pilot date moves.

### Gate 2 — Post-22 June, pre-first R68 submission (lawyer)

Triggered: when the R68 ODS output engine (Phase 2) is built and the charity is ready to make its first real Gift Aid claim.

Lawyer reviews:

- The R68 ODS file format as produced by SwiftCause against the HMRC `R68GAD_V1_00_0_EN` template
- The end-to-end claim process (charity downloads file, logs into Government Gateway, uploads to Charities Online)
- SwiftCause's regulatory posture documentation confirming the platform is not acting as HMRC tax agent

Gate 2 is a shown-output sign-off only. No submission occurs until the lawyer has reviewed and confirmed.

### Gate 3 — Post-first successful submission (commercial baseline)

Triggered: after the charity's first R68 submission is accepted by HMRC without rejection or query.

This sets the baseline for commercial launch of the Gift Aid feature to other charities. Gate 3 may be months after Gate 1.

---

## 8. Lawyer engagement scope — Wednesday 28 May inquiry

The pricing inquiry being sent to the lawyer on Wednesday 28 May 2026 covers the following defined scope.

### Deliverable 1 — SaaS pilot agreement template

A software vendor framing (not a financial services or intermediary framing). Must include a liability cap appropriate for a charitable sector pilot and a data processor agreement (DPA) covering donor declaration data under UK GDPR.

### Deliverable 2 — Gift Aid declaration wording review (Gate 1)

Review of the declaration text as displayed to donors in all 3 write paths (kiosk, online form, admin-entered on behalf of donor). Confirmation that the wording satisfies HMRC requirements: donor full name, home address (line 1 and postcode minimum), and an accurate taxpayer confirmation statement.

### Deliverable 3 — R68 ODS output and claim process review (Gate 2)

Review of the R68 ODS file format produced by SwiftCause and the claim submission workflow. This is a review of shown output, not a submission service. Timing: this deliverable is not needed until Phase 2 is built — estimated post-22 June.

### Deliverable 4 — Regulatory posture confirmation

Written confirmation of SwiftCause's regulatory posture: the platform generates and provides data to the charity; the charity is the HMRC-registered entity and the submitting party; SwiftCause does not act as an HMRC tax agent or claims intermediary.

### Deliverable 5 — GDPR data processor terms

Data processor agreement covering donor declaration data (name, address, taxpayer status). Must address UK GDPR Article 28 requirements for processor contracts, data retention periods (6 years for Gift Aid declarations, 2 years for GASDS records).

---

## 9. Outstanding decisions

The following items are unresolved and have a named owner. None of these is a nice-to-have — each blocks a downstream dependency.

| Decision                                                                                                            | Owner                                                                         | Blocks                                                                                                                                                       | Status                                                         |
| ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Pilot charity community buildings ownership + event status (4 buildings: own/lease? events/year? attendance/event?) | Pilot charity contact                                                         | Phase 1.5 building onboarding; R68CB eligibility determination                                                                                               | Question not yet sent — action for Qamar this week             |
| Companies House incorporation                                                                                       | Incorporation owner                                                           | Lawyer engagement (lawyer cannot execute pilot agreement until the legal entity exists); and ultimately HMRC Gift Aid registration (if not already in place) | Incorporation underway — chase needed                          |
| R68CB exact template name and column format                                                                         | Audit author + Qamar to verify with HMRC documentation ahead of Phase 2 build | Phase 2 R68CB ODS output engine                                                                                                                              | Not yet confirmed — research task before Phase 2 sprint starts |
| Date format in R68 ODS: DD/MM/YYYY vs DD/MM/YY                                                                      | Audit author                                                                  | P1-6 (or first Phase 2 task touching R68 output)                                                                                                             | To verify against `R68GAD_V1_00_0_EN.ods` before P1-6 begins   |

---

## Change log

2026-05-26 | v1.0 | Initial document. Captures 3-process HMRC model, Tier 0/1/2 opt-in, per-record tracking fields, Phase 1/1.5/2 dependency map, pilot specifics, 3-gate sign-off cadence, lawyer engagement scope, and outstanding decisions. Based on 26 May audit and session decisions.
