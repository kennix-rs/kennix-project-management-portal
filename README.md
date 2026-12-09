# Kennix Quality & Project Management

React/TypeScript preview of the KENNIX Quality & Project Management portal: the stage after Architecture. Built from the "Quality & Project Management CRM Page" document (2026-12-01): the KENNIX Project Management Master Process Flow, the mandatory documentation, the CRM status table, the three-level quality control system, the mandatory quality hold points, the stage-wise quality approval process, the final quality inspection checklist, the snag list, the customer walkthrough and the customer handover kit. It runs on its own sample data in `localStorage`; a `LocalProjectManagementService` sits in front of it so the backend can replace it later, as in the Telesales portal.

It runs in one of two modes:

- **API mode** (`VITE_DATA_MODE=api`, with `VITE_API_URL` pointing at the backend's `/api/v1`): `ApiProjectManagementService` uses the KENNIX backend (`kennix-rs/kennix-backend`, `/project-management/`), which keeps each project in this portal's own shape and enforces the same rules with the same messages. Sign-in uses real accounts (JWT; Project Management members only: Executive = Project Manager, Senior Executive = Quality Engineer, Manager = Head); the clock is the real time. Architecture's stage 14 opens a project here; projects still at that stage are listed as incoming.
- **Preview** (the default): `LocalProjectManagementService` keeps its own sample data in `localStorage`, on a demo clock that starts Mon 16 Nov 2026, 10:00 IST.

## Preview logins

Password `Preview@123` for all. The sign-in page offers these accounts only in `npm run dev` and in the browser preview mode; a build on the live API (`VITE_DATA_MODE=api`) neither shows them nor contains the password, unless `VITE_PREVIEW_LOGINS=true`. The accounts:

- `rajat.khurana@kennix.in`: Project Manager (reports to Deepak)
- `sahil.grover@kennix.in`: Project Manager (reports to Deepak)
- `anjali.rao@kennix.in`: Quality Engineer, the "Supervisor" who approves each construction stage (reports to Deepak)
- `deepak.joshi@kennix.in`: Head of Project Management

Project managers see the projects allocated to them; the Quality Engineer and the Head see every project. The contractor, the third-party consultant, Finance and Customer Support don't sign in: the project manager (or the Quality Engineer) records their work with who did it.

## Workflow (master process flow)

1. **Project handover from Architecture & CRM:** the Architecture to Project Management Handover Checklist, item by item (drawings, GFC, BOQ, final quotation, tri-party agreement, 20% received, approvals, land and soil reports, requirements, commitments).
2. **Project manager allocation & kickoff meeting:** the Head confirms or changes the project manager named at the Architecture handover; the kickoff with the customer, contractor, architect and project manager (minutes, decisions, how the customer gets updates).
3. **3A Construction planning & scheduling** (Project Management Plan, Baseline Construction Schedule for the nine construction stages, Project Risk Register) and **3B Quality inspection & monitoring plan** (ITP with the 11 hold points, Level 2 Quality Engineer, Level 3 consultant, laboratory).
4. **Site readiness & contractor mobilization:** the Construction Readiness Checklist (site inspection, resources, permissions, safety readiness) and the Site Inspection Report.
- **Checkpoint 1 · Construction commencement clearance** (Head).
5–8. **The construction cycle, repeated for each construction stage** (Foundation, Plinth, Structural, Masonry, MEP, Waterproofing, Plastering, Flooring, Painting & Finishing): the contractor executes (5); KENNIX monitors progress (6A: DPR, WPR, MPR, planned vs actual), materials and workmanship (6B: MIR and Material Approval Register, test reports, safety observations), budget and payments (6C) and customer communication (6D); the stage-wise quality approval process (contractor completes → internal QC → Work Inspection Request → Quality Engineer inspects the stage's hold points and checks → **checkpoint 2** quality clearance, or an NCR → rectification → reinspection); the **milestone payment recommendation** (7); **change management and escalations** (8: design change requests, variation orders, escalations).
9. **Construction completion & internal inspection:** the Final Quality Inspection Checklist (31 points in 5 sections) and hold point 11.
10. **Snag list & defect rectification:** each snag with an owner, target date, before and after photographs and reinspection evidence.
- **Checkpoint 3 · Final quality & completion clearance** (Quality Engineer).
11. **Customer walkthrough & final inspection:** the 11 activities; the Customer Final Inspection & Acceptance Form.
12. **12A Final financial reconciliation** and **12B Completion & handover documentation** (the 24-item Customer Handover Kit).
- **Checkpoint 4 · Customer acceptance & handover readiness** (Head).
13. **Final project handover to customer:** keys, documents, warranties; the Final Project Handover Certificate signed by the customer, the contractor and KENNIX; the Customer Satisfaction Survey.
14. **Post-construction & warranty support:** the Warranty & Defect Liability Register (12 months), service requests, closure.

Each project shows its CRM status (the document's 32 statuses, with the process owner) and five parallel status fields: construction, quality, payment, customer approvals, escalations. The Documents tab tracks the 35 mandatory documents.

## Rules

- A stage opens once everything before it is done; a done stage is frozen. Every stage lists what it still needs.
- Checkpoints 1 and 4 are signed off by the Head, checkpoint 3 by the Quality Engineer, after the project manager asks; they can be sent back with a reason. Nobody signs off their own project.
- A construction stage starts only after the one before it is cleared and its milestone payment recommended; the payment itself runs in parallel.
- Payments: 20% before the handover (Architecture), 75% in construction milestones (10/10/20/8/7/5/5/5/5%), the last 5% plus approved variations at the final settlement.
- A change needs the customer's approval before the Head approves it; an approved cost is added to the contract value.
- Open high-severity safety observations hold checkpoint 1; open NCRs hold the final inspection and checkpoint 3; open snags and escalations hold checkpoint 4.
- A project closes after the 12-month defect liability period with no open service requests; it is then read-only.

## Sample data

Sunita Rana (KX-2026-000139) continues the Architecture demo: handed over on 10 Nov 2026 with FQ-000139 (₹1.29 Cr), TPA-000139 and the MC Panchkula permit; Rajat is verifying the handover documents. Devinder Grewal (KX-2026-000147, Architecture stage 14) shows as arriving from Architecture. Seventeen other projects (2026, 2025 and 2024 journeys) exist only in this demo, one at each status; Sanjay Kalra (KX-2025-000371) has the document's sample snag list. The preview clock starts at Monday 16 Nov 2026, 10:00 IST. Saved data uses `kennix.project-management.state.v1`. Uploads keep the file name only.

## Run and check

API mode against a local backend: `VITE_DATA_MODE=api npm run dev -- --port 5180` (the backend's development CORS allows port 5180).

```bash
npm install
npm run dev -- --port 5180
npm run lint && npm run typecheck && npm test && npm run build
```
