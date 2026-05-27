# SwiftCause Gift Aid — Complete System Design v7.0 (DRAFT — IN PROGRESS)

> **STATUS: DRAFT — REALITY AUDIT PENDING**
>
> This document is published as work-in-progress to give the team visibility ahead of the formal v7 release (target: 1 June 2026).
> Sections carry CONFIRMED CURRENT / DRIFTED / ASPIRATIONAL / UNKNOWN tags per Documentation Management Plan §4 Amendment 4.
> Do NOT treat any unverified claim in this draft as canonical until the reality audit is complete.

---

# v7.0 — 26 May 2026 — Consolidated

---

# v7 Change Log — 26 May 2026

This version absorbs Paras's compliance audit (26 May 2026, doc id 1u49rMGx5y6hErI5nyuZGHRCUEY2ejv54HhPWCjNLuhA) and Qamar's 3-process + multi-building scope decisions.

Changes from v6:

- §8 — added §8.4 covering ODS export format, Box 1/2, 1,000-row limit

- §9 — REWRITTEN to reflect that standard GASDS is NOT a file submission; uses a verified-total model (see new §26 for architecture)

- §26 — NEW: GASDS Verified-Total Architecture

- §27 — NEW: Phased Remediation Plan

- §28 — NEW: Charity Registration & Scheme Opt-In (Tier 0/1/2 + multi-building 1-5 cap)

- §29 — NEW: Community Buildings GASDS (R68CB) — third HMRC submission process

v6 is preserved at id 1t3z6wHS8mOlchekWYk5VjEzjXJD7aBEX2A5SPErxbSE for audit trail. v7 is the new canonical reference.

Pilot date: 22 June 2026 (the pilot charity).

---

[NOTE TO EDITOR: Sections 0–8 below are preserved verbatim from v6. §8.4 is the only addition within §8. Sections 13–25 from v6 must be manually copied in before removing this note — see §12 placeholder below.]

---

0. PM Decisions (accumulated v3.0 – v6.0)

The following decisions were made across versions v3.0 through v6.0. Each is recorded here as the canonical reference. Decisions are immutable unless a new version explicitly supersedes them.

0.1 v3.0 Decisions — Option A vs Option B Architecture

DECISION: Option A or Option B as the default Gift Aid capture path?

Option A (on-screen, synchronous) is the default and primary path. Option B (QR follow-up, asynchronous) is an optional enhancement that runs alongside Option A via the GA-09 retroactive queue — not a separate mode.

Option A delivers immediate HMRC compliance — declaration created at donation time, all required fields captured, audit trail complete from second one. Option B's \~14% follow-up conversion means 86% of skipped donations have no Gift Aid — unacceptable if used as primary path. Option B is valuable as post-donation recovery (exactly what GA-09 does).

DECISION: Does the GiftAidDeclaration data model change?

The GiftAidDeclaration interface is FROZEN per HMRC requirements. Three new tracking fields added: captureMethod, capturedAt, capturedFromToken. All existing HMRC-facing fields are unchanged.

HMRC requires specific fields for a valid declaration — these cannot be renamed, removed, or restructured. The three new fields are audit/operational metadata SwiftCause needs internally.

DECISION: Is QR follow-up a separate flow or an enhancement to GA-09?

QR follow-up (Option B) is a structured implementation of GA-09 retroactive flow — not a separate product mode or campaign config. GiftAidFollowUpToken is the mechanism by which GA-09 operates.

Creating a per-campaign config flag for "Option A or B" would add architectural complexity and introduce compliance risk if misconfigured.

0.2 v4.0 Decisions — Item Donations and Classroom

DECISION: Should ItemDonation use a virtual donation approach or real money flow?

Item donation uses REAL money flow only. When items are sold, a Donation document is created with sourceType: "item_sale" and the actual sale amount. No virtual/notional amounts. Gift Aid is claimed on ACTUAL sale proceeds only.

HMRC requires Gift Aid to be claimed on the actual amount of money received. Using estimated values would produce incorrect claim amounts and could result in claim rejection or over-claiming.

0.3 v5.0 Decisions — Option B+ HYBRID Flow

DECISION: What is the recommended default flow type for new campaigns?

HYBRID (Option B+). Provides 25-35% Gift Aid opt-in vs 8-12% for plain Option B, without the 4-6 minute kiosk time of Option A. Campaign admins can change per campaign via GA-14.

Industry benchmarks from comparable contactless giving systems. To be validated by GA-15 analytics with SwiftCause's own data after pilot launch.

DECISION: Should A/B test weights be included in DonationFlowConfig?

No. A/B weights are NOT in scope for the pilot. flowType is a fixed campaign setting: HYBRID, OPTION_A_FULL, or OPTION_B_QR. A charity configures once and all donors on that campaign see the same flow.

Probabilistic A/B routing adds significant complexity: weighted random selection, session persistence, cohort analytics. None of that is necessary to validate Option B+ — run one flow type per campaign and compare across campaigns. True A/B testing is a post-pilot enhancement.

0.4 v6.0 Decisions — Admin Screen Architecture

DECISION: Should ThankYouScreenConfig and GiftAidTypesConfig be standalone admin screens?

No. Both are consolidated into GA-14 DonationFlowConfig at /admin/settings/donation-flows. No separate screens or routes.

Thank You screen settings (headline, button text, boost text, timeout) are campaign-level settings naturally part of flow configuration. A dedicated screen adds navigation complexity for settings that belong together.

DECISION: Should DonorManagement (/admin/donors) and UserManagement (/admin/users) be the same screen?

Completely separate. /admin/users = staff admin accounts (team members who log in to SwiftCause). /admin/donors = donorProfiles collection (supporters who have donated). Different data, different permissions, different use cases.

Combining them would create confusion and permission complexity. Donors are never admins. Admins are not donors in the system.

---

1. Why Gift Aid Exists — the HMRC Basis

Gift Aid is a UK government scheme that allows HMRC-registered charities to reclaim the Income Tax a donor has already paid on the money they donate. When a UK taxpayer donates £100 and signs a Gift Aid declaration, HMRC pays the charity an additional £25 — the basic rate Income Tax (20%) the donor paid on the £125 they had to earn to have £100 to give. The charity receives £125 in total with no additional cost to the donor.

The maths: For every £1 donated with Gift Aid, the charity receives £1.25. Calculation: donation amount divided by 0.80 times 0.20 = 25% of the donation amount. On a £50 donation, charity receives an additional £12.50 from HMRC.

Who can claim: Only HMRC-registered charities. SwiftCause's charity clients must be registered — SwiftCause itself is the platform, not the claimant.

What HMRC needs: A valid Gift Aid declaration containing: donor full name, home address, explicit statement they want Gift Aid applied, confirmation they have paid sufficient UK Income or Capital Gains Tax.

Record retention: All Gift Aid declarations and associated donation records must be retained for a minimum of six years after the most recent Gift Aid claim is made on them. HMRC can audit at any time within that window.

Higher rate donors: A donor paying 40% or 45% Income Tax can personally claim the difference between their rate and basic 20% rate through self-assessment. SwiftCause does not handle this — it is between the donor and HMRC.

What invalidates a claim: Declaration not consented. Address is a work or PO Box address. Donor has not paid sufficient tax. Declaration wording does not match HMRC Chapter 3. Charity name absent from declaration.

---

2. The Three-Tier Gift Aid Model

SwiftCause operates three distinct Gift Aid pathways simultaneously. These are not mutually exclusive — they run in parallel on different donation types. The treasurer or charity admin decides which claims to submit at year-end; the system surfaces the data to make that easy.

Tier 1 — Standard Gift Aid: Full declaration captured at point of donation. Data required: full name, home address, postcode, HMRC declaration consent. No donation cap. Claim value: 25% of donation amount. HMRC submission: included in standard R68 claim batch. Tickets: GA-01 through GA-09.

Tier 2 — GASDS (Small Donations): No declaration — bulk claim on small contactless/cash donations. Used when address capture was not possible. No donor data required. Individual donations must be £30 or less. Annual cap: 10x the standard Gift Aid claimed in that tax year. Claim value: 25% of eligible donation amounts. Treasurer claims manually based on GASDS pool data. Separate GASDS claim via HMRC Charities Online manual entry.

Tier 3 — Retroactive Gift Aid: Declaration captured after the donation has already been made. Used when donor opts in retrospectively via email follow-up or self-service portal. Full name, home address, postcode required. No donation cap. Claim value: 25% of donation amount. Included in standard R68 batch with later declaration date.

Important: GASDS cannot be triggered programmatically. A donation cannot be routed to GASDS in code just because address capture failed. GASDS eligibility is assessed at year-end by the charity treasurer based on the full pool of qualifying contactless/cash donations. SwiftCause's role is to correctly flag donations where Gift Aid was not captured (isGiftAidCaptured: false, giftAidEligible: true) so the treasurer has the right data when making the GASDS claim. The system does not decide — the treasurer does.

---

3. Donor Flow — What Happens at the Kiosk

The following describes the complete screen-by-screen experience. Two capture paths exist: Option A (on-screen, synchronous — default and primary) and Option B / B+ (QR follow-up, asynchronous — recovery path). All screens are Next.js App Router components in the Next.js branch.

3.1 Option A vs Option B — Side-by-Side Comparison

Option A — On-Screen (PRIMARY): HMRC compliance immediate — all fields at donation time. Perfect audit trail from second 1. Conversion rate approximately 100% of donors who opt in on boost panel complete declaration. Higher donor effort on kiosk. Simple admin — all declarations ready by end of day. captureMethod: ON_SCREEN. Declaration created immediately after payment_intent.succeeded webhook. SwiftCause role: Primary path — always offered first.

Option B / B+ — QR Follow-up (GA-09): HMRC compliance delayed — gap between donation and declaration (hours to 30 days). Valid under 4-year window. Conversion rate: B approximately 14%, B+ HYBRID 25-35% of donors who see QR link complete follow-up. Lower donor effort on kiosk. Higher admin complexity — declarations arrive over 1-30 days. captureMethod: POST_DONATION_QR. Declaration created when donor completes follow-up form. SwiftCause role: Recovery path — offered on Thank You screen if donor skips Option A.

3.2 Screen 1 — Gift Aid Boost Panel (GiftAidBoostPanel.tsx)

After donor selects donation amount and before payment screen. GiftAidBoostPanel.tsx in Next.js branch only. Placed before payment so it feels like part of donation configuration, not an interruption.

Step 1: Donor selects donation amount. DonationScreen.tsx holds selectedAmount in React state. On "Continue", navigates to GiftAidBoostPanel if campaign.giftAidEnabled is true.

Step 2: Boost panel appears. Full-screen: "Add 25% at no cost to you." Impact calculator shown. giftAidAmount = Math.round(donationAmount \* 0.25).

Step 3: Eligibility question. "Are you a UK taxpayer?" Two buttons: "Yes, add Gift Aid" and "No, continue without". Yes goes to GiftAidDetailsPanel. No goes to payment screen directly.

3.3 Screen 2 — Declaration Form (GiftAidDetailsPanel.tsx)

Critical HMRC compliance screen. Every field must be captured correctly. Mobile-first, kiosk-optimised (large tap targets, 16pt minimum font). Combined checkbox replaces two separate checkboxes (v3.0 update).

Step 4: Name fields. First name and last name separately. Min 2 characters each. Concatenated to donorFullName for HMRC.

Step 5: Declaration text displayed. FULL HMRC-compliant text shown in bordered box BEFORE consent checkbox. "[Charity Name]: I want to Gift Aid my donation and any donations I make in the future or have made in the past four years to [Charity Name]. I am a UK taxpayer and understand that if I pay less Income Tax and/or Capital Gains Tax than the amount of Gift Aid claimed on all my donations in that tax year, it is my responsibility to pay any difference." Charity name from organisation.name. Text stored verbatim.

Step 6: Combined consent checkbox. Single checkbox: "I confirm I want Gift Aid on this donation and that I am a UK taxpayer." Sets both giftAidConsent: true AND ukTaxpayerConfirmation: true. Submit disabled until ticked.

Step 7: declarationType selector. Radio or dropdown: "past_and_future" (default) | "current_year" | "single_donation". Controls declaration scope.

Step 8: GDPR checkbox. Separate: "I agree to this data being used to process my Gift Aid claim." Required. dataProcessingConsent stored.

Step 9: Future consent (optional). "Apply Gift Aid to all future donations I make to this charity." Unchecked by default. Sets futureConsent: true.

3.4 Screen 3 — Address Capture (GA-06)

Step 10: Address capture. UK Postcode entered first. "Find Address" triggers Royal Mail PAF lookup — returns dropdown. Donor selects. Or manual: house number + street, town/city.

Step 11: Home address confirmation. After address filled: "Please confirm this is your home address." homeAddressConfirmed: true stored.

Step 12: Email address (optional). For Gift Aid confirmation receipt. If paying via Apple/Google Pay, requestPayerEmail flag (SP-08) pre-populates from wallet.

3.5 Payment Sequence (Option A)

Step 13: Declaration written to Firestore. submitGiftAidDeclaration.ts writes with status: "pending", donationId: null. Returns declarationId. Written BEFORE payment.

Step 14: Payment intent created. createKioskPaymentIntent Cloud Function. declarationId in Stripe metadata. Returns clientSecret.

Step 15: Payment processed. Stripe processes via charity connected account. 3DS handled (SP-01).

Step 16: Webhook upgrades declaration. stripeWebhook Cloud Function. Updates giftAidDeclarations/{declarationId}: status to "active", donationId to paymentIntentId, donationAmount, giftAidAmount, hmrcClaimStatus to "pending". GA-02: retry logic on this step (Sprint 1 P0).

Step 17: Confirmation screen. ResultScreen shows donation + Gift Aid amounts. If flowType is HYBRID or OPTION_B_QR, transitions to Thank You screen.

Step 18: Confirmation email. If donorEmail captured: Gift Aid declaration confirmation email (GA-04).

---

4. Data Capture — Every Field and Why

Every field in a Gift Aid declaration. Fields marked HMRC Required will invalidate the claim if missing or incorrect.

donor_first_name (String, HMRC Required): Minimum 2 characters. Given name — initials alone not sufficient per HMRC Chapter 3.

donor_last_name (String, HMRC Required): Minimum 2 characters. Stored separately, combined to donorFullName for HMRC.

address_line1 (String, HMRC Required): Must include house number or name. Cannot be PO Box or work address.

address_line2 (String, NOT Required): Optional second line.

address_city (String, HMRC Required): Town or city. Required for complete home address.

address_county (String, NOT Required): Optional.

address_postcode (String, HMRC Required): Full UK postcode in uppercase. e.g. M1 4BT, not just 4BT. SP-07 fixes truncation bug.

address_country (String, HMRC Required): Always "GB" for UK-eligible donations.

home_address_confirmed (Boolean, HMRC Required — process): Donor explicitly confirmed address is HOME address.

gift_aid_consent (Boolean, HMRC Required): True = donor agreed to Gift Aid. Must be active opt-in, not pre-ticked.

taxpayer_confirm (Boolean, HMRC Required): Donor confirms UK taxpayer status. Combined with giftAidConsent in single checkbox.

data_processing_consent (Boolean, HMRC Required — GDPR): Required under UK GDPR to process donor's personal data for Gift Aid.

future_consent (Boolean, NOT Required): If true, future donations from this donor automatically covered.

declaration_text (String, HMRC Required): Verbatim HMRC-approved wording with charity name inserted. Must match Chapter 3 exactly.

declaration_type (String, HMRC Required): past_and_future | current_year | single_donation.

tax_year (String, HMRC Required): UK tax year format "2025-26". April 6 boundary. GA-01 fixes calendar year bug.

donation_amount (Integer, HMRC Required): In pence (e.g. 5000 = £50.00).

gift_aid_amount (Integer, HMRC Required): In pence. Math.round(donation_amount \* 0.25).

declaration_timestamp (DateTime, HMRC Required — audit): UTC timestamp of submission.

declaration_ip_address (String, HMRC Required — audit): IP address of device at time of declaration. Server-side capture.

declaration_user_agent (String, HMRC Required — audit): Browser/device agent string. Server-side capture.

capture_method (String, HMRC Required — v3): ON_SCREEN | POST_DONATION_QR | ITEM_SALE_COMPLETION.

hmrc_claim_status (String, HMRC Required — process): pending to included to submitted to paid.

donor_email (String, NOT Required): Not HMRC-required. Used for GA-04 confirmation email.

---

5. Technical Sequence — Payment and Declaration

Architecture principle: Donations in SwiftCause are ONLY created by the Stripe webhook (payment_intent.succeeded). The frontend never writes a donation document directly. This ensures every donation record has a verified, completed Stripe payment behind it. Gift Aid declarations are the only exception — they are written before payment, with status "pending", and upgraded to "active" by the webhook when payment succeeds.

Step 1: Declaration written to Firestore. submitGiftAidDeclaration.ts writes with status: "pending", donationId: null. Returns declarationId. Collection: giftAidDeclarations.

Step 2: declarationId stored in state. Held in React state. Passed to payment intent creation as metadata. Not stored in localStorage.

Step 3: Payment intent created. createKioskPaymentIntent Cloud Function called. declarationId included in Stripe metadata. Metadata: { campaignId, organisationId, kioskId, declarationId, isGiftAid: "true", platform: "kiosk" }.

Step 4: Stripe metadata audit. SP-03: Verify full metadata payload is under 500-char limit. If over limit, move address to Firestore and pass only declarationId in Stripe metadata.

Step 5: Payment processed by Stripe. Stripe processes via charity connected account. 3DS triggered if required (SP-01).

Step 6: Webhook received and validated. stripeWebhook Cloud Function. Validates webhook signature using Stripe secret (SEC-05).

Step 7: Idempotency check. Check whether donation/{paymentIntentId} already exists. If yes, skip.

Step 8: Donation document created. donations/{paymentIntentId}. Fields: amount, currency, campaignId, organisationId, kioskId, isGiftAid: true, declarationId, donorEmail, platform, timestamp.

Step 9: Declaration upgraded. giftAidDeclarations/{declarationId} updated: status to "active", donationId to paymentIntentId. GA-02: retry logic + error logging on this step (Sprint 1 P0).

Step 10: Campaign totals updated. campaign.raisedAmount incremented. campaign.donorCount incremented. Firestore FieldValue.increment is atomic.

Step 11: Email triggered. If donorEmail present: onDonationCreated trigger sends receipt + Gift Aid confirmation emails (GA-04).

---

6. Firestore Schema — How Gift Aid Data is Stored

6.1 giftAidDeclarations collection

Document ID: auto-generated UUID. Referenced by declarationId in donation documents and Stripe metadata.

id (String): Document ID, also stored as field for queries.

donationId (String): Null until payment confirmed. Set by webhook.

organisationId (String): Links to the charity's organisation document.

donorFullName (String): firstName + " " + lastName for HMRC records.

donorTitle (String): Optional (Mr/Ms/Dr etc). Not required by HMRC.

donorEmail (String): Optional. For confirmation email only.

addressLine1 (String): House number and street.

addressLine2 (String): Optional second line.

addressCity (String): Town or city.

addressCounty (String): Optional.

addressPostcode (String): Full UK postcode, uppercase, e.g. "M1 4BT". Never truncated.

addressCountry (String): Always "GB".

homeAddressConfirmed (Boolean): Donor explicitly confirmed home address.

declarationText (String): Full HMRC wording with charity name inserted. Stored verbatim.

declarationTimestamp (Timestamp): UTC time of declaration submission.

declarationIpAddress (String): Device IP at time of declaration (server-side).

declarationUserAgent (String): Browser/OS agent string (server-side).

taxYear (String): UK tax year e.g. "2025-26" (Apr 6 boundary). GA-01 fixes calendar year bug.

declarationType (String): past_and_future | current_year | single_donation.

donationAmount (Integer): In pence. Set by webhook on payment confirmation.

giftAidAmount (Integer): In pence. Math.round(donationAmount \* 0.25).

giftAidConsent (Boolean): Donor ticked combined consent box.

ukTaxpayerConfirmation (Boolean): Donor confirmed UK taxpayer status. Combined with giftAidConsent.

dataProcessingConsent (Boolean): GDPR consent for data processing.

futureConsent (Boolean): Covers future donations to this charity.

status (String): "pending" | "active" | "invalid" | "claimed".

hmrcClaimStatus (String): "pending" | "included" | "submitted" | "paid".

hmrcClaimBatchId (String): ID of the HMRC claim batch this was submitted in.

captureMethod (String [v3]): "ON_SCREEN" | "POST_DONATION_QR" | "ITEM_SALE_COMPLETION".

capturedAt (Timestamp [v3]): When declaration was actually captured.

capturedFromToken (String [v3]): FK to giftAidFollowUpTokens if captured via QR follow-up.

thankYouFlow (Boolean [v5]): True when initiated via QR on kiosk Thank You screen.

itemDonationId (String [v4]): FK to itemDonations. Null for standard donations.

originalDeclarationDate (Timestamp [v4]): Date donor first consented for item donations.

supersededByDeclarationId (String): If donor updates details, old declaration FK to new one.

isValid (Boolean): False if declaration later found invalid.

validationErrors (Array): List of validation failure reasons if any.

createdAt (Timestamp): Document creation time.

updatedAt (Timestamp): Last modification time.

6.2 hmrcClaimBatches collection

id (String): Auto-generated UUID.

organisationId (String): The charity this claim is for.

claimPeriodStart (Date): Start of the donation period being claimed.

claimPeriodEnd (Date): End of the donation period being claimed.

taxYear (String): UK tax year e.g. "2025-26".

totalDonations (Integer): Number of declarations in this batch.

totalGiftAidAmount (Integer): Total Gift Aid value in pence across all declarations.

claimFileName (String): Filename of the generated ODS claim file. [v7: was CSV, now ODS]

claimFileUrl (String): Firebase Storage URL for the file.

claimFileChecksum (String): SHA-256 hash for integrity verification.

status (String): "draft" | "reviewed" | "submitted" | "paid".

generatedBy (String): UserId of the admin who generated the batch.

submittedAt (Timestamp): When submitted to HMRC.

hmrcReference (String): HMRC claim reference number on submission.

hmrcResponse (Object): Raw HMRC response stored for audit.

6.3 donations collection — Gift Aid fields

isGiftAid (Boolean): True if Gift Aid was selected.

isGiftAidCaptured (Boolean): True if declaration was completed. False if donor skipped.

giftAidAmount (Integer): In pence. The uplift amount HMRC will pay.

giftAidDeclarationId (String): FK to giftAidDeclarations document.

giftAidEligible (Boolean): True if donation could have been GA eligible (UK, amount > 0). Used for GASDS assessment.

sourceType (String [v4]): "cash" | "item_sale" | "class_session".

itemDonationId (String [v4]): FK to itemDonations. Null for cash donations.

itemSaleId (String [v4]): FK to itemSales. Null for cash donations.

gasdsPotential (Boolean [v7]): True if eligible for GASDS consideration (amount <= £30, contactless, Donation Mode, no GA declaration).

gasdsBuildingId (String [v7]): FK to communityBuildings if kiosk is building-mapped.

gasdsStream (String [v7]): "standard" or "community_building" — set at batch review time.

gasdsClaimBatchId (String [v7]): FK to the GASDS claim batch that included this donation.

6.4 giftAidFollowUpTokens collection [v3.0]

id (String): Cryptographically random one-time-use token.

donationId (String): FK to the donation this token is for.

organisationId (String): For org-scoped access control.

campaignId (String): Campaign the donation was made to.

donationAmount (Integer): In pence. Pre-populated on follow-up form.

status (String): "pending" | "accessed" | "completed" | "expired".

email (String): Donor email if captured.

giftAidDeclarationId (String): FK to declaration once completed.

expiresAt (Timestamp): +30 days from creation.

accessedAt (Timestamp): When donor first opened the link.

completedAt (Timestamp): When declaration was submitted.

reminderSentAt (Timestamp): If admin sent a reminder email.

initiatedFrom (String [v5]): "THANK_YOU_SCREEN" | "RESULT_SCREEN" | "ADMIN_RETROACTIVE".

thankYouScreenEventId (String [v5]): FK to thankYouScreenEvents. Attribution chain.

createdAt (Timestamp).

6.5 donorProfiles collection [v2.0]

Org-scoped. One document per donor per organisation, keyed on email address. Powers returning donor recognition.

email (String): Primary key / matching field.

organisationId (String): Org-scoped.

firstName (String): From most recent declaration.

lastName (String): From most recent declaration.

hasActiveDeclaration (Boolean): True if valid declaration with futureConsent.

lastDeclarationId (String): FK to most recent declaration.

lastDeclarationDate (Timestamp).

firstDonationDate (Timestamp).

preferredGiftAidType (String [S3]): "ON_SCREEN" | "POST_DONATION_QR".

addressLine1 (String [S3]): From most recent declaration.

addressCity (String [S3]).

addressPostcode (String [S3]).

totalDonations (Integer [S3]): Count.

totalDonationAmount (Integer [S3]): In pence.

donationIds[] (Array [S3]): FK list to donations.

declarationIds[] (Array [S3]): FK list to declarations.

subscriptionIds[] (Array [S3]): FK list to subscriptions.

createdAt (Timestamp).

updatedAt (Timestamp).

---

7. Admin Tooling — What Charity Admins See and Do

7.1 Gift Aid Dashboard (GA-07 — Sprint 2)

Summary cards: Total Gift Aid value pending claim. Total claimed to date this tax year. Number of declarations awaiting review. Estimated HMRC payment date.

Declarations table: Columns: Donor name, postcode, donation date, amount, Gift Aid amount, tax year, captureMethod, status. Sortable and filterable by date range, status, tax year, captureMethod.

Validation flags: Declarations with warnings highlighted amber. Possible: postcode format invalid, address appears work address, declaration more than 4 years old. Admin can investigate and mark valid/invalid.

Tax year filter: Filter by UK tax year. Shows Apr 6 to Apr 5 boundaries correctly.

GASDS eligible pool tab: Donations where isGiftAidCaptured: false and giftAidEligible: true. Shows count, total, average. Treasurer uses to assess GASDS claim potential.

QR Follow-ups tab [v3]: Donations where token was created. Shows token status (pending/accessed/completed/expired). "Send reminder" button.

Retroactive queue tab: Donations where donorEmail captured but no declaration. "Send Gift Aid invitation" button triggers GA-09 tokenised email.

7.2 HMRC Claim Generation (GA-08 — Sprint 2)

Step 1: Select claim period. Admin selects start and end date. System warns if period overlaps previously submitted batch.

Step 2: Preview summary. Count, total Gift Aid, warnings. Admin resolves or proceeds.

Step 3: Generate ODS. [v7: ODS format, not CSV] HMRC-compatible ODS per R68 format. Tab named R68GAD. One row per donor (aggregated). Full postcode on every row. Stored in Firebase Storage under /hmrcClaims/{organisationId}/{claimBatchId}.ods. SHA-256 checksum.

Step 4: Review and download. Admin downloads ODS. Reviews donor names, amounts, postcodes. Can remove rows before finalising. "Finalise Batch" locks batch, marks declarations as hmrcClaimStatus: "included".

Step 5: Submit to HMRC. Admin manually uploads ODS to HMRC Charities Online (charities.hmrc.gov.uk). Done OUTSIDE SwiftCause — HMRC does not yet offer direct API submission.

Step 6: Record and mark. Admin enters HMRC reference number. SwiftCause updates batch to "submitted". When paid: admin marks "paid".

---

8. HMRC Claim Generation and the Declaration Text

8.1 The Required Declaration Wording

HMRC Chapter 3 — Required declaration text (exact):

[Charity Name]: I want to Gift Aid my donation and any donations I make in the future or have made in the past four years to [Charity Name]. I am a UK taxpayer and understand that if I pay less Income Tax and/or Capital Gains Tax than the amount of Gift Aid claimed on all my donations in that tax year, it is my responsibility to pay any difference.

Charity name source: organisation.name from Firestore. Fetched at render time. Not hardcoded.

Stored verbatim: The exact text shown to the donor is stored in declarationText. HMRC can inspect what the donor actually agreed to.

Four-year backdating: The "past four years" clause retroactively covers donations made up to four years ago.

Future donations clause: The "future donations" clause means if the donor donates again, Gift Aid applies automatically if declaration still valid.

8.2 HMRC ODS Format (R68) [v7: was CSV, now ODS]

Donor title (Optional).

Donor first name (Required, Given name, not initials, max 35 chars).

Donor last name (Required, max 35 chars).

House name or number (Required, max 40 chars for address line 1).

Postcode (Required, Full postcode, space included, NEVER truncated, standard format XX1 1XX).

Aggregated donations (Yes if multiple donations from same donor aggregated, must be Yes for same-donor rows).

Sponsorship donations (No for direct donations).

Date of donation (DD/MM/YYYY format, date of donation not declaration).

Donation amount (In pounds and pence, no currency symbol).

Box 1 amount (Donations on or after HMRC Gift Aid registration date).

Box 2 amount (Donations before HMRC Gift Aid registration date — retrospective 4-year claims).

8.3 Format Decision — Resolved in v7

The question of CSV vs XML from v6 is superseded by Paras's audit finding (26 May 2026): the required format is ODS. The giftAidCsv.ts file must be replaced with an ODS generator. Tab must be named R68GAD. This is a GA-08 scope expansion item and a P0 blocker for the 22 June pilot.

---

8.4 ODS Export Format — Mandatory for HMRC Charities Online (R68)

[v7 NEW — Block 1 from Paras's audit]

Critical finding from Paras's compliance audit (26 May 2026): HMRC Charities Online does NOT accept CSV files for R68 Gift Aid submissions. The required format is ODS (OpenDocument Spreadsheet). This supersedes the CSV references throughout earlier sections of this document. All references to "CSV" in sections 7.2, 8.2, and 8.3 should be read as "ODS" for the purposes of the R68 submission file.

Required file format: ODS (OpenDocument Spreadsheet). HMRC Charities Online rejects CSV uploads. The platform must generate an ODS file, not a CSV.

Required tab name: The declarations tab inside the ODS must be named exactly R68GAD. Any other tab name causes silent rejection by HMRC's upload processor.

Box 1 vs Box 2: Box 1 = Gift Aid on donations made on or after the date the charity registered for Gift Aid. Box 2 = Gift Aid on donations made BEFORE the registration date (retrospective claims under the 4-year window). These are separate columns in the ODS. The system must distinguish pre- and post-registration donations and route them to the correct box. This requires hmrcGiftAidRegistrationDate stored on the organisation document.

1,000-row limit: A single ODS submission file cannot exceed 1,000 donor rows. If a claim batch contains more than 1,000 declarations, it must be split into multiple ODS files, each uploaded separately to HMRC Charities Online. The claim batch generator (GA-08) must enforce this split automatically.

Same-donor aggregation: If one donor has made multiple donations in the claim period, those donations MUST be aggregated into a single row per donor. The "Aggregated donations" column must be set to "Yes." Separate rows per donation for the same donor will cause HMRC to count each row as a separate claim — leading to over-declaration.

Postcode normalisation: Full UK postcode in standard format with a single space (e.g. BS1 4DJ, not BS14DJ). HMRC's validator rejects non-standard postcode formatting.

Field length limits: First name max 35 characters. Last name max 35 characters. Address line 1 max 40 characters. Any field exceeding the limit must be truncated at the limit. The GA-08 generator must validate and warn on fields approaching the limit.

Sub-£20 grouping: Donations under £20 may be grouped into a single aggregated row per HMRC guidance, with date set to the last donation in the group. The ODS generator should offer this as an option for high-volume charities to reduce row count.

Action required (Jitesh): Replace giftAidCsv.ts with giftAidOds.ts. Target format: ODS. Tab must be named R68GAD. Box 1/2 split logic must be driven by the charity's hmrcGiftAidRegistrationDate. 1,000-row split must be automatic. This is a blocker for GA-08 sign-off and cannot go live with CSV output.

---

9. GASDS — The Small Donations Top-Up: How Submission Actually Works

[v7 REWRITE — Block 2. Original v6 §9 deleted and replaced in full.]

Important correction from Paras's audit (26 May 2026): The original §9 described GASDS as if it produced a file submission alongside the R68. This is incorrect. GASDS uses a verified-total model — the charity declares aggregate totals through HMRC Charities Online's online form, with no ODS or CSV file attached. This section replaces the original §9 in its entirety.

9.1 What GASDS Is

GASDS (Gift Aid Small Donations Scheme) allows a charity to claim a 25% top-up on small cash and contactless donations where no Gift Aid declaration was obtained. It was designed for street collections, church door buckets, and contactless giving points — situations where collecting a name and address from every donor is impractical.

Who qualifies: HMRC-registered charities that have also made a successful standard Gift Aid claim in the same tax year (or in at least one of the two previous tax years, for charities in their first years of Gift Aid registration).

Eligible donation types: Cash donations of £30 or less. Contactless card/phone taps of £30 or less. Collections during qualifying community events.

What is NOT eligible: Online donations via a website or app. Bank transfers. Direct debits. Donations over £30. Any donation where a Gift Aid declaration was captured (that goes through the R68 route — it cannot be claimed twice).

Annual cap — standard: £8,000 of eligible small donations per tax year, generating a maximum £2,000 GASDS top-up.

Annual cap — community buildings: An additional £8,000 per qualifying community building (up to 5 buildings maximum — see §28 and §29). A charity with 3 qualifying buildings has a total annual GASDS space of £8,000 + £8,000 + £8,000 + £8,000 = £32,000.

9.2 The 10:1 Matching Requirement

GASDS claims cannot exceed 10 times the charity's successful standard Gift Aid claim in the same tax year.

If the charity's standard Gift Aid claim totals £600 in the tax year, the maximum GASDS claim is £6,000. If the charity wants to claim the full £8,000 GASDS allowance, it needs at least £800 in standard Gift Aid in the same tax year. This calculation uses the gross donation value on which Gift Aid was claimed, not the Gift Aid amount itself.

SwiftCause surfaces this ratio in real time on the admin dashboard GASDS tab, showing current standard GA total, current GASDS pool, and the gap between them. The treasurer sees the exact amount of additional standard Gift Aid declarations needed to unlock the remaining GASDS space.

9.3 How GASDS Is Actually Submitted — The Verified-Total Model

GASDS does NOT produce an ODS file. There is no R68 equivalent for GASDS. The submission process is:

Step 1: The charity treasurer logs in to HMRC Charities Online.

Step 2: They navigate to the GASDS claim section (separate from the Gift Aid R68 section).

Step 3: They manually enter the total number of qualifying small donations, the total aggregate amount, and whether the community building uplift applies and for how many buildings.

Step 4: HMRC calculates and pays 25% of the declared total (subject to the 10:1 cap and annual cap).

SwiftCause's role: Generate a verified GASDS summary report showing the treasurer the exact figures to enter into HMRC Charities Online. The report is NOT uploaded — it is used by the treasurer as a reference to manually enter the totals. The system must produce figures the treasurer can certify with confidence.

9.4 What SwiftCause Tracks for GASDS

isGiftAidCaptured: false plus giftAidEligible: true (donations collection) — identifies donations that may qualify for GASDS.

donationAmount of £30 or less (donations collection) — amount filter.

paymentMethod: contactless (donations collection) — method filter — card or phone tap only.

campaignMode: donation (campaigns collection) — excludes all Activity Mode payments.

gasdsBuildingId (donations collection, new field) — links donation to a specific community building for per-building cap tracking.

Running 10:1 ratio (computed in admin dashboard) — real-time eligibility check against standard GA total.

9.5 What the GASDS Summary Report Contains

Claim period (tax year and date range). Total number of qualifying small donations. Total aggregate amount. Standard Gift Aid total for the same tax year (for 10:1 verification). GASDS claim amount (25% of eligible total, capped at 10:1 limit and annual cap). Per-building breakdown if community building uplift applies. Treasurer certification statement confirming figures are accurate.

The treasurer uses this report to manually enter the GASDS claim into HMRC Charities Online. They do not upload this report to HMRC.

9.6 Why SwiftCause Cannot Auto-Submit GASDS

GASDS submission is a manual declaration by the charity's authorised person (typically the treasurer). HMRC does not offer an API endpoint for GASDS claims. The charity's authorised signatory must personally certify the figures entered into HMRC Charities Online. SwiftCause generates the verified data; the treasurer certifies and submits.

This is architecturally different from the Gift Aid R68 path, where the ODS file is the submission artefact. For GASDS, the summary report is the preparation tool, and the HMRC Charities Online form entry is the act of submission.

---

10. Retroactive Gift Aid — The Recovery Flow (GA-09)

GA-09 covers two scenarios: (1) a donor who paid without Gift Aid but whose email was captured; (2) a declaration that was written but never linked to a payment because payment failed.

10.1 Donor Email Follow-up

Step 1: Donation made without declaration. Donor skips Gift Aid. donation.isGiftAidCaptured = false, giftAidEligible = true.

Step 2: Appears in retroactive queue. Admin dashboard retroactive tab. Firestore query: organisationId, isGiftAidCaptured: false, giftAidEligible: true, donorEmail not null.

Step 3: Admin sends invitation. Admin clicks "Send Gift Aid invitation". System sends personalised email with secure tokenised link. Link expires 30 days.

Step 4: Donor completes declaration. Donor clicks link. Pre-filled: campaign name, date, amount. Enters name, home address, consent. Submits. GiftAidDeclaration created, linked retroactively to original donationId.

Step 5: Declaration linked. Original donation updated: isGiftAid: true, giftAidDeclarationId, giftAidAmount. Declaration eligible for next HMRC claim batch.

10.2 Orphaned Pending Declarations

Detection: Admin dashboard flags declarations with status "pending" that are more than 24 hours old.

Recovery: If donor later makes the same donation and provides email, admin can manually link the pending declaration to the new donation document.

Expiry: Pending declarations older than 30 days are auto-marked as "abandoned". Retained in Firestore for audit (6-year rule) but excluded from HMRC claim batches.

---

11. Returning Donors — The Recognition Flow

If a donor has previously given Gift Aid consent with futureConsent: true, SwiftCause can recognise them on subsequent donations and apply Gift Aid without making them fill in the form again. Requires email to be captured on both visits. Implemented in DI-01 and DI-02 (Sprint 3).

Step 1: Previous declaration exists. Donor has prior giftAidDeclaration with futureConsent: true, status: "active". Declaration still valid (within 4 years).

Step 2: Email captured on kiosk. Donor provides email (typed or via Apple/Google Pay requestPayerEmail). DI-01: email stored in donorProfiles collection.

Step 3: Recognition prompt. Instead of full Gift Aid form: "Welcome back! You've previously set up Gift Aid with [Charity]. We'll apply it automatically to your donation today." Option to "Update my details" or "Continue".

Step 4: Implicit Gift Aid applied. Payment proceeds. Stripe metadata includes existing declarationId. Webhook links donation to existing declaration.

When the recognition flow cannot apply: requires (a) donor email on current donation, (b) prior declaration for this organisation, (c) futureConsent: true on prior declaration, (d) declaration within 4-year validity window, (e) charity name unchanged.

---

12. Compliance Gaps and Remediation Plan

The Gift Aid system has structural compliance gaps that prevent live HMRC claims. None are blocking for platform launch (declarations can be collected before any claims are made), but all must be resolved before the first claim file is generated.

Tax year uses calendar year (P0): System writes taxYear as calendar year (2025). HMRC requires UK tax year notation (2025-26), with year boundary at April 6. Fix: GA-01 — Sprint 1. Fix giftAidTaxYearHelper.ts.

No webhook retry / error logging (P0): If Firestore write inside webhook fails, donation exists but declaration is never upgraded from "pending" to "active". Silent, permanent loss. Fix: GA-02 — Sprint 1. Add try/catch + structured error logging on declaration upgrade step. Exponential backoff retry.

Declaration text not HMRC-verified (P0): Declaration text shown to donors has not been formally checked against HMRC Chapter 3. Charity name may be hardcoded. Fix: GA-03 — Sprint 1. Audit declarationText generation. Verify wording matches Chapter 3 exactly. Inject charity name from organisation.name.

Stripe metadata 500-char limit (P0): Stripe metadata values capped at 500 chars per key. Full donor address may silently truncate. Fix: SP-03 — Sprint 1. Measure payload. If over limit, move address to Firestore.

Postcode truncation in ODS (P0) [v7: was CSV]: giftAidCsv.ts may truncate postcode. HMRC requires full postcode on every row. Fix: SP-07 — verify full postcode. Also see §8.4 — full ODS migration required.

No confirmation email to donor (P1): After Gift Aid declaration, donor receives no confirmation. Fix: GA-04 — Sprint 1. Cloud Function sends confirmation email.

No E2E compliance sign-off (P1): Gift Aid flow has not been tested end-to-end against HMRC requirements. Fix: GA-05 — Sprint 1. Qamar walks full flow on staging.

No postcode validation / home address confirm (P1): Fix: GA-06 — Sprint 2. Royal Mail PAF lookup. Home address confirmation step.

No HMRC claim batch generation (P1): No UI or tool for generating the HMRC-format claim file. Fix: GA-08 — Sprint 2. Claim batch generator — ODS format, R68GAD tab, Box 1/2 split, 1,000-row limit. See §8.4.

---

[MERGE NOTE — EDITOR ACTION REQUIRED: Sections 13 through 25 from v6 (id 1t3z6wHS8mOlchekWYk5VjEzjXJD7aBEX2A5SPErxbSE) must be inserted here verbatim before this document is finalised. No modifications are made to those sections. Sections covered: §13 Ticket Map GA-01 to GA-09, §14 Item Donation Deferred Declaration Model, §15 Classroom/Batch Payment Collection, §16 Donation Type Comparison Extended Model, §17 Updated Compliance Gap Register v4.0, §18 Tickets GA-12/GA-13/CS-01 to CS-04, §19 Updated Roadmap v4.0, §20 Option B+ High-Footfall Thank You + QR Flow, §21 Updated Ticket Map v5.0 Additions, §22 Complete Donation Flow Comparison v5.0, §23 Admin Screen Architecture Complete Map, §24 New Tickets ADM-01 to ADM-03, §25 Updated Ticket Count v6.0. Once copied in, remove this note.]

---

26. GASDS Verified-Total Architecture

[v7 NEW — Block 3]

This section documents the full technical architecture supporting the GASDS verified-total model described in §9. It covers the data pipeline from donation capture through to the treasurer's submission workflow.

26.1 The Three GASDS Streams

SwiftCause now tracks three distinct GASDS streams, each with its own eligibility rules, annual cap, and submission pathway.

Stream 1 — Standard GASDS: annual cap £8,000. Submission: HMRC Charities Online manual entry. Does not require a community building.

Stream 2 — Community Building GASDS: annual cap £8,000 per building up to 5 buildings. Submission: HMRC Charities Online manual entry (R68CB form). Requires qualifying community building meeting 6-event / 10-donor threshold.

Stream 3 — Retrospective GASDS (prior years): same caps and rules applied to a prior tax year. Submitted as a separate HMRC Charities Online claim for the prior year.

26.2 Donation Tagging at Point of Capture

When a contactless donation is made in Donation Mode without Gift Aid capture, the webhook assigns the following fields on the donation document:

isGiftAidCaptured: false

giftAidEligible: true

gasdsPotential: true — new field, set when amount is £30 or less and paymentMethod is contactless

gasdsBuildingId: null — populated if kiosk is mapped to a community building

gasdsStream: null — computed at batch review time, not at donation time

The gasdsStream field is deliberately not set at donation time because stream assignment depends on the full-year standard Gift Aid total, which is not known until the treasurer initiates a batch review.

26.3 The GASDS Summary Report Generation Flow

Step 1: Treasurer initiates batch review from admin dashboard GASDS tab.

Step 2: System queries all donations in the period where gasdsPotential is true, grouped by gasdsBuildingId (null = Stream 1, non-null = Stream 2).

Step 3: System fetches the standard Gift Aid total for the same tax year from submitted hmrcClaimBatches (status "submitted" or "paid") to compute the 10:1 cap.

Step 4: System applies caps. Stream 1 is capped at the lesser of 10x standard GA and £8,000. Stream 2 is capped per building at the lesser of 10x standard GA across all streams, £8,000 per building, across at most 5 buildings.

Step 5: System generates the GASDS Summary Report showing: period and tax year; Stream 1 total (count and amount); Stream 2 breakdown per building (building name, event count from gasdsBuildingEventLog, donor count per event, eligible total); standard GA total used for 10:1 verification; capped claim amount per stream; combined claim total; certification statement.

Step 6: Treasurer reviews, adjusts if needed (e.g. excludes buildings not yet meeting the 6-event threshold), and uses the report to enter figures into HMRC Charities Online.

26.4 New Firestore Collections Supporting GASDS Architecture

gasdsBuildingEventLog collection: tracks qualifying events in community buildings for the 6-event / 10-donor threshold.

Fields: id (auto UUID), organisationId, buildingId (FK to communityBuildings), eventDate, donorCount (unique donors making donations at this event), totalAmount (aggregate donation amount in pence), qualifyingDonations (count of donations £30 or less with no GA declaration), createdAt.

Updated donations collection — new fields:

gasdsPotential (Boolean): True if eligible for GASDS consideration.

gasdsBuildingId (String): FK to communityBuildings if kiosk is building-mapped.

gasdsStream (String): "standard" or "community_building" — set at batch review time.

gasdsClaimBatchId (String): FK to the GASDS claim batch that included this donation.

26.5 10:1 Ratio Enforcement

The 10:1 check must be performed at batch review time, not at donation time, because standard Gift Aid batches are submitted monthly and the full-year total is not known at any individual donation's point of capture. A charity starting the tax year with low Gift Aid may later catch up — auto-blocking GASDS at donation time would incorrectly exclude eligible donations.

The admin dashboard GASDS tab shows: current standard GA total (year-to-date, submitted batches only); current GASDS pool total; 10:1 ratio showing current standard GA times 10 as maximum GASDS claim; gap alert (amber or red) when GASDS pool approaches or exceeds 10:1 limit; projection of estimated year-end GASDS entitlement based on current donation mix.

---

27. Phased Remediation Plan

[v7 NEW — Block 4]

This section captures the remediation actions required following Paras's compliance audit (26 May 2026). Items are assigned to phases aligned with the 22 June 2026 pilot go-live.

27.1 Phase 0 — Pre-Pilot Blockers (must be complete by 22 June 2026)

These items must be closed before the the pilot charity pilot goes live. Any open item in this phase is a P0 blocker.

R68 format: CSV to ODS. Replace giftAidCsv.ts with ODS generator. Tab name must be R68GAD. Box 1/2 split logic. 1,000-row auto-split. Owner: Jitesh. Ticket: GA-08 (expand scope). Status: Open.

Same-donor aggregation. ODS generator must aggregate multiple donations from the same donor into one row per claim period. Owner: Jitesh. Ticket: GA-08 (expand scope). Status: Open.

Postcode normalisation. Ensure standard XX1 1XX format with single space before upload. Owner: Jitesh. Ticket: SP-07 (expand). Status: Open.

Field length validation. First name / last name / address line 1 truncation at HMRC limits (35/35/40 chars) with admin warning. Owner: Jitesh. Ticket: GA-08 (expand scope). Status: Open.

GASDS summary report generator. Generate verified-total summary report for treasurer GASDS manual entry. Must include 10:1 check. Owner: Yuvraj. Ticket: GA-new-01. Status: Open.

Bug #691 resolution. Bug #691 invalidates the Gift Aid path in the pilot. Must be closed before 22 June. Owner: TBC. Ticket: #691. Status: Open — P0.

Organisation HMRC registration date field. Add hmrcGiftAidRegistrationDate to organisation document. Required for Box 1/2 split in ODS. Owner: Jitesh. Ticket: ORG-new-01. Status: Open.

27.2 Phase 1 — Post-Pilot, Pre-Scale (June to August 2026)

Items that are not blocking for the the pilot charity pilot but must be complete before the platform scales to additional charities.

Community building GASDS tracking. gasdsBuildingId field on donations. communityBuildings collection. gasdsBuildingEventLog. Per-building cap enforcement. Owner: Yuvraj. Target: July 2026.

R68CB submission flow (§29). Admin workflow for Community Buildings GASDS claim. Separate from standard GASDS summary report. Owner: Yuvraj. Target: July 2026.

Charity registration onboarding flow (§28). Tier 0/1/2 registration prompts. HMRC registration date capture. Qualifying period tracker. Owner: incorporation owner. Target: July 2026.

Multi-building kiosk mapping. Admin UI to map kiosks to community buildings. Up to 5 buildings per charity. Owner: incorporation owner. Target: August 2026.

GASDS 10:1 gap alert. Real-time ratio display on admin dashboard GASDS tab. Amber/red alerts. Projection. Owner: Yuvraj. Target: August 2026.

27.3 Phase 2 — Growth Tier (post-scale)

HMRC API integration — direct ODS submission to HMRC (no manual upload) — HMRC API not yet publicly available.

Automated GASDS cap modelling — predictive model for year-end GASDS entitlement based on current donation mix.

Address change detection for returning donors — flag when returning donor's stored address differs from wallet-sourced address.

Royal Mail PAF lookup — postcode-to-address lookup to reduce manual address entry errors.

27.4 Audit Trail for This Remediation Plan

This is the canonical record of what changed between v6 and v7. For HMRC audit purposes:

1. The Gift Aid R68 submission format is confirmed as ODS (not CSV). This corrects a misunderstanding in v1 through v6 of this document.

2. GASDS submission is confirmed as a manual verified-total declaration via HMRC Charities Online (not a file upload). This corrects the implication in v6 §9 that GASDS produces a file submission.

3. Three submission processes are now documented: (1) R68 ODS for Gift Aid, (2) GASDS manual total entry via HMRC Charities Online, (3) R68CB for Community Buildings GASDS (§29).

---

28. Charity Registration & Scheme Opt-In (Tier 0 / Tier 1 / Tier 2)

[v7 NEW — Block 5]

This section documents the onboarding architecture for charity Gift Aid registration and GASDS scheme opt-in. It reflects Qamar's 3-process decision (26 May 2026): SwiftCause must support three distinct HMRC submission processes, and the onboarding flow must guide charities through the correct registration tier.

28.1 The Three Registration Tiers

Tier 0 — Not yet registered: Charity Commission registered but has NOT applied to HMRC for Gift Aid. Gift Aid: not available. GASDS: not available. Qualifying period: not started.

Tier 1 — Gift Aid registered, fewer than 2 complete tax years: Applied and approved for Gift Aid, but fewer than 2 complete tax years of registration. Gift Aid: yes — can collect declarations and make R68 claims. GASDS: partial — limited rules apply (small charities exemption may apply). Qualifying period: in progress.

Tier 2 — Full GASDS eligibility: Registered for Gift Aid for 2 or more complete tax years. Gift Aid: yes. GASDS: yes — full GASDS including community building uplift. Qualifying period: met.

28.2 The Qualifying Period Tracker

The GASDS qualifying period requires 2 complete UK tax years of Gift Aid registration. A charity that registered on 1 October 2024 completes its first full tax year on 5 April 2025, and its second on 5 April 2026. It reaches Tier 2 from 6 April 2026.

SwiftCause must: capture the charity's hmrcGiftAidRegistrationDate at onboarding; compute tier2EligibleFrom (the first 6 April that falls at least 2 complete tax years after hmrcGiftAidRegistrationDate); surface the Tier status and tier2EligibleFrom date in the admin dashboard Gift Aid tab; prevent GASDS claims from being generated for Tier 0 charities; show a qualifying period countdown for Tier 1 charities.

28.3 Scheme Opt-In at Onboarding

Step 1: Confirm Charity Commission registration number (validated against public register).

Step 2: Select Gift Aid status — "Already registered with HMRC for Gift Aid" or "Not yet registered" or "In the process of applying."

Step 3: If already registered: enter hmrcGiftAidRegistrationDate. System computes Tier automatically.

Step 4: If not yet registered: system shows the HMRC registration process summary and sets Tier 0. Donations can be collected but Gift Aid claims are blocked until registration is confirmed.

Step 5: GASDS opt-in: if Tier 2, charity can opt in to GASDS tracking. System asks whether the charity has qualifying community buildings (see §29).

Step 6: Community building registration: if yes, charity registers up to 5 buildings (name, address, postcode). Each building will be linked to kiosks.

28.4 Multi-Building Cap — 5 Building Maximum

HMRC caps the community building GASDS uplift at 10 buildings per charity. Qamar's decision (26 May 2026) is to implement a 5-building maximum in the SwiftCause platform, providing margin below the HMRC limit and reducing complexity.

Each community building has its own £8,000 annual GASDS cap; requires its own 6-event / 10-donor threshold to be met in the tax year; is tracked separately in the communityBuildings collection and gasdsBuildingEventLog; can have multiple kiosks mapped to it.

28.5 communityBuildings Firestore Collection

id (String): Auto UUID.

organisationId (String): Org scope.

buildingName (String): Name of the building e.g. "St Mary's Church Hall".

addressLine1 (String): Building address.

addressPostcode (String): Full postcode.

kioskIds (Array): List of kiosk IDs mapped to this building.

isActive (Boolean): Whether this building is currently active for GASDS.

hmrcBuildingRef (String): HMRC's reference for this building if assigned.

taxYearEventCounts (Map): Event count per tax year e.g. 2026-27:8, 2025-26:12.

taxYearDonorCounts (Map): Unique donor count per tax year.

taxYearGasdsTotal (Map): GASDS eligible total in pence per tax year.

qualifyingFrom (Date): Date from which this building meets the threshold (computed).

createdAt (Timestamp).

updatedAt (Timestamp).

---

29. Community Buildings GASDS (R68CB) — Third HMRC Submission Process

[v7 NEW — Block 6]

This section documents the third HMRC submission process: the R68CB Community Buildings GASDS claim. This is distinct from standard GASDS (Stream 1, §9) and from the standard Gift Aid R68 (§8). The three processes run in parallel for charities with qualifying community buildings.

29.1 What Makes a Community Building Qualify

HMRC requires, per building per tax year: at least 6 separate qualifying events/sessions/services in the building; at least 10 people making donations at each qualifying event; donations collected at those events must meet the standard GASDS eligibility criteria (Donation Mode, £30 or less, contactless or cash, no Gift Aid declaration).

SwiftCause tracks both thresholds via the gasdsBuildingEventLog collection. The admin dashboard shows, per building: events this tax year (count vs 6 required); average unique donors per event (count vs 10 required); whether the building currently qualifies for the uplift; projected qualification date if below threshold.

29.2 How R68CB Submission Works

Like standard GASDS (§9.3), the R68CB is a manual verified-total declaration — there is no file upload. The charity treasurer enters into HMRC Charities Online: the name and address of each qualifying community building; for each building the total number of qualifying small donations and the aggregate amount. HMRC computes and pays 25% of the declared total per building, subject to the per-building £8,000 annual cap and the overall 10:1 matching rule (which applies across all GASDS streams combined).

29.3 The R68CB Summary Report

SwiftCause generates a separate R68CB summary report for the treasurer, one section per qualifying community building.

Building identification: name, address, HMRC building reference if held.

Qualifying threshold status: events this year (e.g. "8 of 6 required — QUALIFIES"), average donors per event (e.g. "23 of 10 required — QUALIFIES").

Eligible donations: count and aggregate total of qualifying donations linked to this building via gasdsBuildingId.

GASDS claim amount: 25% of eligible total, capped at £8,000.

Standard GA cross-check: confirmation that the 10:1 ratio across all streams is not exceeded.

Treasurer entry: exact figures to enter into HMRC Charities Online for this building.

29.4 Combined GASDS Dashboard View

The admin dashboard GASDS tab surfaces all three streams in a single combined view.

Stream 1 — Standard GASDS: annual space £8,000.

Stream 2 — Building A (e.g. "St Mary's Church Hall"): annual space £8,000.

Stream 2 — Building B: annual space £8,000.

(Up to 5 buildings, each with £8,000 annual space.)

Combined total: up to £48,000 annual GASDS space (£8,000 standard plus up to 5 x £8,000 buildings).

The combined GASDS claim across all streams is capped at 10 times the charity's standard Gift Aid in the same tax year. This cap applies to the sum of all streams, not to each stream independently.

29.5 Ticket Requirements for R68CB

GA-CB-01: gasdsBuildingEventLog collection and event recording via kiosk check-in or manual entry. Phase 1.

GA-CB-02: Per-building threshold tracker in admin dashboard (6-event / 10-donor counters). Phase 1.

GA-CB-03: R68CB summary report generator (separate from standard GASDS summary report). Phase 1.

GA-CB-04: Kiosk-to-building mapping admin UI (§28 — up to 5 buildings per org). Phase 1.

GA-CB-05: Combined GASDS dashboard view (all streams, combined 10:1 check). Phase 1.

29.6 Decisions Recorded (26 May 2026)

Maximum 5 community buildings per charity: HMRC allows up to 10. SwiftCause caps at 5 to reduce complexity and provide margin. Revisit post-scale if charities with more than 5 buildings are onboarded.

R68CB is Phase 1, not Phase 0: No charity in the 22 June pilot has qualifying community buildings. R68CB is not a blocker for the the pilot charity pilot.

Three submission processes are canonical: From 26 May 2026, the canonical model is: (1) R68 ODS for Gift Aid, (2) GASDS manual total for standard small donations, (3) R68CB manual total for community building small donations. No other submission paths exist.

---

End of SwiftCause_GiftAid_SystemDesign_v7_2026-05-26
