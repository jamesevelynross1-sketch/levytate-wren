# LevyTate employee bulk import — employer onboarding enhancement

This feature extends the existing *employer-scoped* Employee/People module, including the setup wizard. It does not add an independent datastore or create learner enrolments.

## Employer journey
1. Open Employees. "Bring your team into LevyTate" is displayed prominently for authorised administrators.
2. Download a blank CSV template, upload a CSV/TSV, or paste cells with a heading row from Excel, Google Sheets or Numbers.
3. Preview parsed rows and check errors.
4. Confirm one atomic batch of up to 500. Failed rows block the entire batch.
5. Employee records appear in the employer workspace after confirmation. This action **does not send invites**, submit applications, create learner enrolments, or change levy/DAS commitments.

## Accepted columns
Required: name, work email, job title, department.
Optional: employee number, site, manager email, platform role, status.
Common equivalent headings (e.g. Full Name, Business Email, Job Role, Business Unit, Payroll Number) are recognised. Manager must identify an active existing Line Manager or an active Line Manager in the same file. Duplicate work email or employee number, invalid role, cross-tenant reference, or invalid row makes the import fail closed.

## Security
- Import data is parsed locally in the browser, not uploaded to an unreviewed file-storage bucket.
- Existing `preparePeopleImport` and the transactional, idempotent employer-scoped RPC are reused.
- Only users with `employees:write` can reach the entrypoint.
- File extensions limited to CSV and TSV, max 2 MB, max 500 rows, exact columns validated.
- For existing XLSX files use spreadsheet copy/paste or export to CSV. Native XLSX import is **not** yet implemented, to avoid introducing an unaudited parser; clearly label this limitation.

## Separate future stage — historical apprentices/learners
Existing apprentices in employer spreadsheets need a **separate** governed import including provider, standard, actual start date, programme status, learner consent and evidence. They must not be marked enrolled or added to DAS commitments from a generic employee file. That migration is not part of this implementation.
