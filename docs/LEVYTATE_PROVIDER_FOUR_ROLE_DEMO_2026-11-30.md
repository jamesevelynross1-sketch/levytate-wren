# LevyTate Provider Partner — four-perspective staging demo (30 November 2026)

## Scope and release
This is a staging-only fictional demonstration of LevyTate's fourth stakeholder: **Provider Partner**. It extends the existing Northstar Manufacturing · Demo workspace `3fde3629-5fc0-4588-81f4-d2858cd9a24c`. It must not publish to Production or modify the AJR Consulting employer or James's separate LevyTate staging workspace.

### Authorised provider
- Fictional provider: Northstar Learning Partner, internal canonical provider ID `sales-demo-northstar-provider`.
- Presenter: `alex.ross@ajrconsulting.co.uk`, bound to an existing Supabase-verified identity, as **Provider Admin** for that fictional provider only. This provider membership is independent of Alex's AJR Consulting Employer Admin membership.
- Provider authentication: `/levytate/provider/login`, **secure emailed provider link**; do not use the three-role internal demonstration code for provider sign-in. Vercel-protected staging must be opened through the private preview URL.
- Current demo employer has granted provider delivery access in a **fictional seed action**. This was created for demo purposes only, with an audit trail, not consent by any real employer.
- Provider visibility remains scoped to specifically selected and authorised employers, programmes, their enrolled learners and current pre-enrolment handoffs. The existing provider authentication and database guards remain unchanged.

## Four-perspective 10–12 minute story

1. **Employee — Taylor Reed:** show personal apprenticeship programme and submitted Data Analyst application, including rationale and support requested. Do not claim a second submission is needed or reset application history.
2. **Line Manager — Sam Carter:** show a genuine direct-report review (Jamie remains in the queue if Taylor has progressed), feedback and learning-time support. Stale direct-report deep links display the recorded application stage, not a spurious failure.
3. **Employer Admin — Alex Morgan:** show decision trail, Taylor's currently Approved for Enrolment / pre-enrolment record, separate learner Riley's active journey, the employer's selected Northstar Learning Partner and DAS budgeting.
4. **Provider Admin — Alex (fictional Northstar provider persona):** sign in separately through `/levytate/provider/login`, open `/levytate/provider/collaboration` to inspect Taylor's employer-approved **pre-enrolment handoff**, record **Accepted for onboarding** with a rationale. This is only an acknowledgment, not an actual learner enrolment or funding approval. In **Programmes & marketing**, edit the fictional submitted Data Analyst showcase or create a draft. In **Delivery updates**, choose the enrolled learner Riley, record actual progress/notes; on the employer side, accept or reject the evidence via **Programmes & Providers → Delivery access & provider reports**. Only accepted learner progress is promoted to the employer-owned learner timeline.

## Provider feature map

### Implemented in this staging iteration
- Two-level verified email provider login and provider-specific memberships.
- Provider-owned **draft and submitted programme proposals**, editable by Provider Admin; linked standard IDs must be approved with a funding band, tied to the selected provider catalogue programme when applicable.
- Detailed showcase copy: target roles, business needs, training and assessment duration, outcome evidence, delivery formats, geographical coverage, cohort options/capacity, employer engagement, learner coaching, assessment methods, workplace requirements, and quality evidence.
- **Hosted marketing links**: HTTPS brochures, course guides, case studies, videos, slide decks and provider website resources. No untrusted local file upload.
- Explicit submitted/pending-review status. Proposals **do not alter the verified canonical catalogue** without a separate LevyTate review.
- Separate **pre-enrolment handoff acknowledgment**, request for additional information or refusal, all requiring meaningful notes and a version; this never approves employer funding or directly enrols learners.
- Existing scoped **programme delivery notes** and enrolled-learner progress updates; employer grant/revoke, review, and promotion of accepted progress to canonical timeline.
- Employer-side submitted programme/material preview and provider handoff replies.
- Existing marketing, provider and programme comparison information already displayed to employers through the catalogue remains intact.

### Required before commercial pilot
- **A true provider catalogue moderation queue** enabling approved, versioned publication of provider-supplied details into employer listings, change notices, missing mandatory-field tracking and reviewer/auditor signoff.
- **Secure file uploads** to private object storage with virus scanning, maximum size/type, role scoping, expiration, version management, signed downloads and employer-controlled visibility. Direct uploads are not implemented in this demo.
- UKPRN and provider identity verification, source evidence for Ofsted status and quality ratings, outcomes and employer testimonials, transparent conflicts, due-date reminders to reverify.
- Structured provider pricing, EPA arrangements, apprenticeship standard version/funding cap, entry requirements, qualification details, delivery geography/availability, cohort calendar, negotiated commercial terms, eligibility disclaimers.
- Programme effectiveness measures: timely starts, 3-way reviews, attendance, protected/off-the-job learning, progress against learner training plan and employer projects, risks/mitigations, support adjustments, EPA readiness, withdrawals/breaks and outcomes.
- Employer communications and task ownership, employer-provided consent and documented data-sharing basis; retained immutable audit and reporting of changes by provider/learner/manager.
- Business dashboards for programme capacity, starts, on-time reviews, progression/achievement and provider performance with evidence and timestamps.
- Real provider-to-employer service requests and opportunity matching (existing backend behind a separately disabled preview feature) should be enabled only after its own demo acceptance.

## Controls and what the demo does not claim
- Provider cannot edit Skills England source standards/funding, approve an internal application, spend a levy balance, see other employers' staff, or directly change the official learner lifecycle.
- Secure provider authentication requires the verified individual email. Fictional `.test` employer demo accounts remain in their existing internal three-role workflow only.
- Local persisted state and server audit are required for all real updates. A failed/uncertain mutation should not be replayed with a new idempotency key.
- The demo provider, its marketing statements and capacity are fictional. The real Skills England ST0118 record is only a reference; it is not proof of an actual provider contract or commercial offering.
- Production and existing real employer records remain untouched.

## Operator checks
1. Verify Northstar demo has provider_delivery_enabled=true, a single active bound Provider Admin, one enabled delivery grant and a linked selected programme.
2. Provider direct login verifies a genuine email link; never pre-accept legal terms, impersonate or disclose a credential.
3. Provider programmes screen returns the single Northstar's data only; a linked programme's valid official standard cannot be changed into another provider's programme.
4. Taylor appears for onboarding (pre_enrolment, Approved for Enrolment), Riley appears for learner progress (enrolled); Jamie is *not* shown as provider-enrolled.
5. Employer review shows submitted provider proposals and any provider updates, with explicit pending/accepted status.
6. Verify forbidden private/other-tenant access, invalid URLs, duplicate submission protections and two distinct user sessions.
7. Confirm no horizontal overflow at 390px or desktop layout regressions; go through the actual provider sign-in and submission flow as the authorised presenter before demonstrating to a prospect.

## Screenshot issue
If a Line Manager opens a stale deep link to Taylor after the application has already been approved, the new manager page gives a neutral stage-change message and a way to clear the old selection. It does not pretend Taylor is still awaiting manager review.
