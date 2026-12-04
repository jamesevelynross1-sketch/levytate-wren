# LevyTate three-role prospect demo

Prepared 28 November 2026. Intended length: 8–10 minutes.

This guide describes the prepared demonstration configuration. **Live release verification, the exact deployed commit and the working URL are recorded in the delivery handover.** Use the pre-demo checklist below before each prospect session.

## Open the demonstration

[Open the staging sign-in page](https://levytate-wren-git-code-bf86bc-jamesevelynross1-sketchs-projects.vercel.app/levytate/login).

Choose **Internal demonstration access**, enter one of the emails below and the dedicated access code supplied separately, then choose **Open demonstration**. The code is intentionally absent from this guide.

| Perspective | Fictional person | Sign-in email | Main purpose |
| --- | --- | --- | --- |
| Employer Admin | Alex Morgan | `admin.demo@levytate.test` | Guided setup, final approval, learner oversight and levy planning |
| Line Manager | Sam Carter | `manager.demo@levytate.test` | Direct reports, application review and support |
| Employee | Taylor Reed | `employee.demo@levytate.test` | Programme discovery, a personal application and progress through reviews |

Use the profile menu at the top right and **Demo perspective** to move between these roles. Each perspective uses its actual role and permissions in the same fictional organisation, **Northstar Manufacturing · Demo**. Confirm the displayed role after switching.

Role switching lasts 30 minutes. If it expires, sign in again through Internal demonstration access. Saved records remain in place; signing out or refreshing does not reset the story.

## The prepared story

The People workspace contains Sam and three direct reports:

- **Taylor Reed:** one prepared Data analyst application. Its first presentation starts at **Draft**. After the operator prepares a repeat presentation, it starts at **More information requested**, ready for Taylor to respond and resubmit. Earlier decisions remain visible in its history.
- **Jamie Ellis:** a separate application already awaiting manager review, useful for showing an existing queue.
- **Riley Bennett:** an enrolled learner with a recorded progress update and manager check-in, ready to show ongoing support.

The catalogue contains **Northstar Learning Partner (fictional demo)** and its published **Data Analyst · Demonstration programme**. The linked apprenticeship standard is a reference record; the provider offer, delivery, verification and availability are simulated demonstration data.

This organisation has a configured workflow: **Employee submission → Line Manager review → Employer Admin final approval → readiness for provider handoff**. This is the selected workflow for this demonstration. It does not change the normal employer workflow or mean that an admin decision automatically enrols someone.

Finance contains 12 hand-authored sample transactions across June–November 2026: a fictional £120,000 opening balance, £72,000 of receipts and £54,000 of spend, leaving **£138,000 at 26 November 2026**. These figures are not a live DAS connection or another employer's financial records.

Confirm Taylor's starting state before presenting:

| Starting state | What to explain | Employee action |
| --- | --- | --- |
| **Draft** · first presentation | Taylor has prepared the original request and is ready to submit it. | **Submit application** |
| **More information requested** · prepared repeat | Taylor is responding to a request for further information on the same application. The previous activity remains in the record. | **Respond and resubmit** |

Both routes continue through the same manager and admin reviews. A prepared repeat is an existing application being reopened; describe the status shown on screen.

## Run the demo

### Opening · 30 seconds

“I’ll follow one apprenticeship request from the employee, through their manager, to the person running the employer programme. Then I’ll show how that connects to learner oversight and levy planning. We’re using a fictional organisation and sample records.”

### 1. Employee · 2 minutes

Sign in as Taylor, or select **Employee** from Demo perspective.

1. On **Home**, show the next action and named owner. Expand **Getting started as an employee** to show the short explanation of the journey.
2. Open **My Apprenticeship**. Show the employer-published Data analyst programme, role fit and programme details. Explain that the employer controls which programmes are published.
3. Open **My Application** and show Taylor's existing answers: the role-related reason, development goal and requested support. For a first presentation, save a small draft edit if useful, then choose **Submit application** once. For a prepared repeat, show the information request, update an answer if useful, and choose **Respond and resubmit** once.
4. Show the resulting status and next owner. Do not start a second application.

Presenter point: “The employee knows what is available, can prepare one considered application and can see who has the next action.”

### 2. Line Manager · 2 minutes

Switch to **Line Manager**. Confirm Sam's name and role.

1. Show **Home** and **My Team**. Sam sees the three assigned direct reports. Taylor's submitted application should now be available for review; Jamie is the existing queue example.
2. Open Taylor's application from **Approvals**. Review the reason, role fit, learning time and support required.
3. Record a clear demonstration rationale and take the workflow's approval action. Show that the next review belongs to Employer Admin.
4. Open Riley's team record briefly to show the current learner stage and recorded support/check-in context.

Presenter point: “The manager has the context to make a decision and support learning in the workplace. The decision and its owner stay visible to the other roles.”

### 3. Employer Admin · 3 minutes

Switch to **Employer Admin**. Confirm Alex's name and role.

1. Open **Applications** and review Taylor's request after the manager decision. Record the final demonstration decision and show readiness for the next handoff. Stop before creating a new enrolment for Taylor.
2. Open **People → Learners** and use Riley's existing enrolled record to show current stage, progress and support. Distinguish the current learner stage from the earlier application approval.
3. Open **Insights & Finance → Finance**. Show the fictional £138,000 historical closing balance, then the levy planner. Explain the difference between source transactions and an indicative future scenario. Any new cohort, start date or price is an assumption; programme and learner eligibility still need checking. This planner uses levy funding. Employer cash, where shown, concerns co-investment or amounts above the funding band.
4. Return to **Home** and choose **Review setup**. Briefly show organisation details, priorities, managers, employees, providers and published programmes. The normal admin setup wizard is retained; do not change organisation configuration during the prospect demonstration.

Presenter point: “The employer can run the approval process, oversee learners and explore the funding effect of future starts in one workspace.”

### Close · 30–60 seconds

“You’ve seen the same request through all three roles, plus an existing learner and a funding scenario. Which part of that process creates the most work for your team today?”

Use the answer to discuss a bounded pilot and the employer's actual workflow. Avoid adding unverified features to the story.

## Repeatability and presentation boundaries

Changes persist between demonstrations. Before the next prospect, ask the demo operator to prepare Taylor's application for another presentation using the reviewed restart procedure. After an application has entered the workflow, this reopens it as **More information requested**, with Taylor as the current owner. The same application, workflow and prior decisions remain recorded. The employee then uses **Respond and resubmit** to return it to manager review.

There is **no presenter reset button**. The operator procedure is limited to Taylor's fictional application and preserves its audit history. An existing learner or enrolment record prevents this restart and requires operator review. Refreshing, signing out or switching roles does not reopen the application.

If the starting state has changed, show its actual recorded status or use Jamie to explain the manager queue. Do not present an old decision as a fresh submission. Riley remains the example for enrolled learner oversight.

This is a staging demonstration with fictional people, provider records and finance. Do not enter prospect personal data, send invitations or messages, record real declarations, accept legal terms on someone's behalf, or promote the deployment to production as part of the demonstration. No external emails are needed for the prepared journey.

Copilot may be discussed as part of the product, but do not promise or present a live AI response unless that precise live interaction has been verified for this release. Likewise, the demonstration is not evidence of full production assurance, complete provider coverage or a confirmed funding entitlement.

## Before each prospect session

- Open the staging URL from the delivery handover and sign in shortly before the meeting so the role-switching session is fresh.
- Confirm **Northstar Manufacturing · Demo**, the intended name and role, and the **Demo mode** indicator. Check that the other two perspectives are available in the profile menu.
- Check Taylor is ready for the employee action: **Draft** for the original presentation, or **More information requested** with Employee as the current owner after a prepared repeat. If a previous demonstration progressed it, arrange the operator restart before the meeting and use the matching action from the table above.
- Check Sam has Taylor, Jamie and Riley as the three active direct reports. Keep Jamie available as the existing review example.
- Check Riley's enrolled record and support context, and the fictional Finance closing balance of £138,000 at 26 November 2026.
- Check **Review setup** opens for the admin and the employee/manager guide summaries expand at the screen size you will present.
- Use the connected Taylor journey for the live story, explain whether this is an initial submission or a response to an information request, and stop before creating a new enrolment. Ask the operator to prepare the next session afterwards.
- Keep the supplied access code separate from prospect-facing materials. Use only the fictional workspace; no external messages, real declarations or production changes are part of this demo.

If a role, record or expected action differs from this guide, resolve it with the demo operator before the prospect session. Consult the delivery handover for the release's tested journey, desktop/mobile evidence and any remaining limitations.
