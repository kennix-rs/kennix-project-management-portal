/**
 * The lists in the "Quality & Project Management CRM Page" document, word for word where the document
 * gives them, plus the preview defaults it leaves open (marked "default").
 */
import type { Answer, ConstructionStageId } from '../types'

// --- Construction stages (the CRM statuses "Foundation In Progress" … "Painting & Finishing In Progress") ---

export interface ConstructionStageDef {
  id: ConstructionStageId
  title: string
  /** The CRM status while the work is going on (owner: Contractor). */
  status: string
  /** Milestone payment as a % of the contract value (default schedule, decided 2026-12-01). */
  percent: number
  /** Nominal working days, for the demo's schedule. */
  days: number
}

export const CONSTRUCTION_STAGES: ConstructionStageDef[] = [
  { id: 'foundation', title: 'Foundation', status: 'Foundation In Progress', percent: 10, days: 40 },
  { id: 'plinth', title: 'Plinth Work', status: 'Plinth Work In Progress', percent: 10, days: 20 },
  { id: 'structure', title: 'Structural Work', status: 'Structural Work In Progress', percent: 20, days: 75 },
  { id: 'masonry', title: 'Masonry Work', status: 'Masonry Work In Progress', percent: 8, days: 35 },
  { id: 'mep', title: 'MEP Work', status: 'MEP Work In Progress', percent: 7, days: 30 },
  { id: 'waterproofing', title: 'Waterproofing', status: 'Waterproofing In Progress', percent: 5, days: 12 },
  { id: 'plastering', title: 'Plastering', status: 'Plastering In Progress', percent: 5, days: 25 },
  { id: 'flooring', title: 'Flooring', status: 'Flooring In Progress', percent: 5, days: 25 },
  { id: 'finishing', title: 'Painting & Finishing', status: 'Painting & Finishing In Progress', percent: 5, days: 35 },
]

export const constructionStage = (id: ConstructionStageId) => CONSTRUCTION_STAGES.find(stage => stage.id === id)!

/** The 20% initial payment Architecture collects before the handover (DOMAIN.md §12). */
export const INITIAL_PERCENT = 20
/** The last 5%, collected at the final financial reconciliation (stage 12A) with any approved variations. */
export const FINAL_SETTLEMENT_PERCENT = 5

// --- Three-level quality control system ---------------------------------------------------------

export const QUALITY_LEVELS = [
  { level: 'Level 1', party: 'Contractor', responsibility: 'Internal quality control and workmanship verification' },
  { level: 'Level 2', party: 'KENNIX Project Management & Quality Team', responsibility: 'Independent monitoring, inspection and compliance verification' },
  { level: 'Level 3', party: 'Qualified Technical Consultant / Third-Party Auditor', responsibility: 'Specialized testing, critical technical verification and independent audits' },
] as const

// --- Mandatory quality hold points --------------------------------------------------------------

export interface CheckItem {
  key: string
  label: string
  /** "Inspection required before" (hold points). */
  before?: string
  group?: string
  /** Items worded "applicable", "where applicable", "as required" or "as per scope" may be N/A. */
  allowNA?: boolean
}

export interface HoldPoint extends CheckItem {
  number: number
  /** The construction stage whose inspection covers it; hold point 11 is part of stage 9. */
  stage: ConstructionStageId | 's9'
}

export const HOLD_POINTS: HoldPoint[] = [
  { number: 1, key: 'HP1', label: 'Building Layout Marking', before: 'Starting excavation', stage: 'foundation' },
  { number: 2, key: 'HP2', label: 'Foundation Excavation', before: 'Laying foundation concrete', stage: 'foundation' },
  { number: 3, key: 'HP3', label: 'Footing Reinforcement', before: 'Concrete pouring', stage: 'foundation' },
  { number: 4, key: 'HP4', label: 'Column Reinforcement', before: 'Concrete pouring', stage: 'structure' },
  { number: 5, key: 'HP5', label: 'Beam and Slab Reinforcement', before: 'Slab concrete pouring', stage: 'structure' },
  { number: 6, key: 'HP6', label: 'Concealed Plumbing', before: 'Closing walls or flooring', stage: 'mep' },
  { number: 7, key: 'HP7', label: 'Concealed Electrical Work', before: 'Plastering or closing walls', stage: 'mep' },
  { number: 8, key: 'HP8', label: 'Waterproofing', before: 'Laying protective finishes or tiles', stage: 'waterproofing' },
  { number: 9, key: 'HP9', label: 'Plumbing Pressure Testing', before: 'Concealing pipelines', stage: 'mep' },
  { number: 10, key: 'HP10', label: 'Electrical Safety Testing', before: 'Final energization and handover', stage: 'finishing' },
  { number: 11, key: 'HP11', label: 'Final Structural or Technical Inspection', before: 'Completion clearance', stage: 's9' },
]

/** Default (decided 2026-12-01): every construction stage's checklist also has these five checks. */
export const COMMON_CHECKS: CheckItem[] = [
  { key: 'C1', label: 'Work completed as per the approved (GFC) drawings and specifications' },
  { key: 'C2', label: 'Materials used are approved (Material Inspection Request)' },
  { key: 'C3', label: 'Contractor’s internal quality check done (Level 1)' },
  { key: 'C4', label: 'Site safety observations for this work closed' },
  { key: 'C5', label: 'Progress photos attached' },
]

/**
 * The contractor's works for each construction stage (CRM corrections 2, item 17; default list). The
 * project manager records each one as done; the Quality Engineer verifies them in the stage's inspection.
 */
export const STAGE_WORKS: Record<ConstructionStageId, string[]> = {
  foundation: [
    'Site cleared and building layout marked', 'Excavation to the designed depth', 'Anti-termite treatment of the pits', 'PCC (plain cement concrete) bed laid',
    'Footing reinforcement and shuttering fixed', 'Footing concrete poured and cured', 'Column necks cast up to plinth level', 'Backfilling and compaction around the footings',
  ],
  plinth: [
    'Plinth beam reinforcement and shuttering fixed', 'Plinth beam concrete poured and cured', 'Damp-proof course (DPC) laid',
    'Plinth filled and compacted in layers', 'Ground floor sub-base (PCC) laid',
  ],
  structure: [
    'Column reinforcement and shuttering fixed, floor by floor', 'Columns cast and cured', 'Beam and slab shuttering, reinforcement and slab conduits fixed',
    'Floor slabs poured and cured', 'Staircase cast', 'Roof slab poured and cured', 'Shuttering removed after the curing period',
  ],
  masonry: [
    'External walls built (brick / block work)', 'Internal partition walls built', 'Lintels and sunshades (chajjas) cast over openings',
    'Sill bands / concrete bands where specified', 'Door, window and ventilator openings as per the drawings', 'Parapet walls on the terrace', 'Masonry cured',
  ],
  mep: [
    'Concealed electrical conduits and boxes fixed', 'Electrical wiring pulled', 'Concealed water supply lines laid', 'Drainage and soil pipes laid',
    'Plumbing lines pressure-tested', 'Earthing pits done', 'Points for AC, geyser and other appliances provided',
  ],
  waterproofing: [
    'Bathroom and toilet floors waterproofed', 'Terrace waterproofing with slope to the drains', 'Balconies and sunken areas waterproofed',
    'Water ponding test done (48 hours)', 'Protective screed laid over the waterproofing',
  ],
  plastering: [
    'Chicken mesh fixed at wall and column joints', 'Internal wall plaster', 'Ceiling plaster', 'External plaster', 'Plaster cured',
  ],
  flooring: [
    'Floor tiles / stone laid', 'Wall tiles in bathrooms and the kitchen', 'Skirting fixed', 'Staircase treads and risers finished', 'Joints grouted and floors cleaned',
  ],
  finishing: [
    'Door and window frames and shutters fixed', 'Wall putty and primer', 'Internal and external painting', 'Switches, sockets and light fittings installed',
    'Sanitary and CP fittings installed', 'Kitchen platform and fittings installed', 'Final site cleaning',
  ],
}

/** One construction stage's works as checklist items (W1, W2, …). */
export function stageWorks(stage: ConstructionStageId): CheckItem[] {
  return STAGE_WORKS[stage].map((label, index) => ({ key: `W${index + 1}`, label, group: 'Works done by the contractor' }))
}

/** The stage-wise quality checklist for one construction stage: the contractor's works, its hold points, then the common checks. */
export function stageChecklist(stage: ConstructionStageId): CheckItem[] {
  const holds = HOLD_POINTS.filter(point => point.stage === stage).map(point => ({ ...point, label: `Hold point ${point.number}: ${point.label}`, group: 'Mandatory quality hold points' }))
  return [...stageWorks(stage), ...holds, ...COMMON_CHECKS.map(item => ({ ...item, group: 'Stage-wise quality checks' }))]
}

// --- Final quality inspection checklist (stage 9) -------------------------------------------------

const finalSection = (group: string, start: number, labels: string[]): CheckItem[] => labels.map((label, index) => ({
  key: `F${start + index}`, label, group, allowNA: /applicable|as required|as per scope/i.test(label),
}))

export const FINAL_INSPECTION: CheckItem[] = [
  ...finalSection('Civil & Structural', 1, [
    'Construction completed as per approved drawings', 'Required structural inspection records available', 'No unresolved structural defects',
    'Walls and ceilings checked', 'Floor levels and finishing verified', 'Visible cracks assessed and addressed',
  ]),
  ...finalSection('Waterproofing & Plumbing', 7, [
    'Terrace and bathroom waterproofing verified', 'No visible water leakage', 'Water supply functioning', 'Drainage functioning',
    'Sanitary fittings functioning', 'Water tanks and pumps tested, where applicable',
  ]),
  ...finalSection('Electrical & Safety', 13, [
    'Electrical points functioning', 'Switches and sockets verified', 'Distribution board verified', 'Earthing and electrical safety test records available',
    'Lighting fixtures functioning', 'Applicable safety systems verified',
  ]),
  ...finalSection('Interior & Exterior Finishing', 19, [
    'Flooring and tiles checked', 'Painting quality verified', 'Doors and windows functioning', 'Locks and hardware verified', 'External elevation completed',
    'Compound wall and gate completed as per scope', 'Site cleaning completed',
  ]),
  ...finalSection('Documentation & Compliance', 26, [
    'All applicable quality test reports available', 'Approved change requests reconciled', 'As-built drawings available as required',
    'Applicable completion and occupancy approvals available', 'Outstanding defects recorded', 'Warranty documents available',
  ]),
]

export const FINAL_SECTIONS = [...new Set(FINAL_INSPECTION.map(item => item.group!))]

// --- Stage 1: Architecture to Project Management Handover Checklist (default) ---------------------

/** What Architecture hands over (DOMAIN.md §6), checked document by document. */
export const HANDOVER_CHECKLIST: CheckItem[] = [
  { key: 'H1', label: 'Frozen architectural plan (customer-approved, checkpoint 1)', group: 'Drawings' },
  { key: 'H2', label: 'Structural drawings', group: 'Drawings' },
  { key: 'H3', label: 'MEP drawings (electrical, plumbing, mechanical)', group: 'Drawings' },
  { key: 'H4', label: 'Coordinated drawing set and GFC (good-for-construction) drawings', group: 'Drawings' },
  { key: 'H5', label: 'Bill of quantities (BOQ)', group: 'Cost & agreement' },
  { key: 'H6', label: 'Final quotation and specifications (checkpoint 3)', group: 'Cost & agreement' },
  { key: 'H7', label: 'Signed tri-party agreement (customer, contractor, KENNIX)', group: 'Cost & agreement' },
  { key: 'H8', label: '20% initial payment received (Finance confirmation)', group: 'Cost & agreement' },
  { key: 'H9', label: 'Statutory approvals and building permit', group: 'Approvals & site' },
  { key: 'H10', label: 'Land documents verification and soil test / land survey reports', group: 'Approvals & site' },
  { key: 'H11', label: 'Customer requirement checklist (A–I) verified against the frozen plan', group: 'Requirements' },
  { key: 'H12', label: 'Commitments made to the customer and contractor details', group: 'Requirements' },
]

// --- Stage 4: Construction Readiness Checklist (default) -------------------------------------------

/** "Site inspection, resources, permissions and safety readiness". */
export const READINESS_CHECKLIST: CheckItem[] = [
  { key: 'R1', label: 'Site inspected with the contractor (Site Inspection Report)', group: 'Site inspection' },
  { key: 'R2', label: 'Site cleared and levelled; boundary and reference levels marked', group: 'Site inspection' },
  { key: 'R3', label: 'Contractor’s site engineer and supervisor deployed', group: 'Resources' },
  { key: 'R4', label: 'Labour and equipment mobilised', group: 'Resources' },
  { key: 'R5', label: 'First materials on site and approved (Material Inspection Request)', group: 'Resources' },
  { key: 'R6', label: 'Temporary water and power connection', group: 'Resources' },
  { key: 'R7', label: 'Site office and material storage set up', group: 'Resources' },
  { key: 'R8', label: 'Building permit and GFC drawings available at the site', group: 'Permissions' },
  { key: 'R9', label: 'Commencement intimated to the authority, where applicable', group: 'Permissions', allowNA: true },
  { key: 'R10', label: 'Neighbour or society permissions, where applicable', group: 'Permissions', allowNA: true },
  { key: 'R11', label: 'Site barricading and safety signage', group: 'Safety readiness' },
  { key: 'R12', label: 'PPE for every worker', group: 'Safety readiness' },
  { key: 'R13', label: 'First-aid kit and emergency contacts displayed', group: 'Safety readiness' },
  { key: 'R14', label: 'Safety induction for the contractor’s team', group: 'Safety readiness' },
]

// --- Stage 2: kickoff attendees ------------------------------------------------------------------

export const KICKOFF_ATTENDEES: CheckItem[] = [
  { key: 'A1', label: 'Customer' }, { key: 'A2', label: 'Contractor' }, { key: 'A3', label: 'Architect' }, { key: 'A4', label: 'Project Manager' },
]

// --- Stage 11: Customer walkthrough & final acceptance ------------------------------------------

export const WALKTHROUGH_ACTIVITIES: CheckItem[] = [
  { key: 'W1', label: 'Explain the completed construction scope' },
  { key: 'W2', label: 'Conduct room-by-room inspection' },
  { key: 'W3', label: 'Demonstrate electrical systems' },
  { key: 'W4', label: 'Demonstrate plumbing and water systems' },
  { key: 'W5', label: 'Demonstrate doors, windows and locking systems' },
  { key: 'W6', label: 'Explain installed equipment and utilities' },
  { key: 'W7', label: 'Record additional customer observations' },
  { key: 'W8', label: 'Coordinate rectification of additional defects' },
  { key: 'W9', label: 'Conduct final reinspection, if required', allowNA: true },
  { key: 'W10', label: 'Obtain customer acceptance' },
  { key: 'W11', label: 'Confirm final handover date' },
]

// --- Stage 12B / 13: Customer Handover Kit -------------------------------------------------------

export const HANDOVER_KIT: CheckItem[] = [
  'Property keys', 'Final architectural drawings', 'Final structural drawings', 'As-built electrical drawings', 'As-built plumbing drawings',
  'As-built drawings for other applicable services', 'Applicable completion certificate', 'Applicable occupancy certificate', 'Material specification records',
  'Quality inspection reports', 'Material and construction test reports', 'Waterproofing warranty', 'Electrical equipment warranties',
  'Plumbing and sanitary fitting warranties', 'Equipment operating manuals', 'Final approved BOQ and variations', 'Final financial reconciliation statement',
  'Payment receipts and applicable invoices', 'Snag List closure report', 'Contractor warranty and defect liability details', 'Maintenance guidelines',
  'Emergency and service contact details', 'Final Project Handover Certificate', 'Customer Feedback Form',
].map((label, index) => ({ key: `KIT${index + 1}`, label, allowNA: /^applicable|other applicable/i.test(label) }))

// --- CRM statuses ----------------------------------------------------------------------------------

export const CRM_STATUSES = [
  { status: 'Project Handover Received', owner: 'Project Management' },
  { status: 'Documentation Verification In Progress', owner: 'Project Manager' },
  { status: 'Project Manager Assigned', owner: 'Project Management Head' },
  { status: 'Kickoff Meeting Completed', owner: 'Project Manager' },
  { status: 'Construction Schedule Approved', owner: 'Project Manager' },
  { status: 'Site Readiness In Progress', owner: 'Contractor / PM' },
  { status: 'Ready for Construction', owner: 'Project Management' },
  { status: 'Construction Started', owner: 'Contractor' },
  { status: 'Foundation In Progress', owner: 'Contractor' },
  { status: 'Plinth Work In Progress', owner: 'Contractor' },
  { status: 'Structural Work In Progress', owner: 'Contractor' },
  { status: 'Masonry Work In Progress', owner: 'Contractor' },
  { status: 'MEP Work In Progress', owner: 'Contractor' },
  { status: 'Waterproofing In Progress', owner: 'Contractor' },
  { status: 'Plastering In Progress', owner: 'Contractor' },
  { status: 'Flooring In Progress', owner: 'Contractor' },
  { status: 'Painting & Finishing In Progress', owner: 'Contractor' },
  { status: 'Quality Inspection Pending', owner: 'Quality Team (Third Party)' },
  { status: 'Quality Rectification Pending', owner: 'Contractor' },
  { status: 'Quality Inspection Cleared', owner: 'Quality Team (Third Party)' },
  { status: 'Milestone Payment Pending', owner: 'Finance' },
  { status: 'Construction Completed', owner: 'Contractor' },
  { status: 'Final Inspection In Progress', owner: 'Quality Team (Third Party)' },
  { status: 'Snag Rectification In Progress', owner: 'Contractor' },
  { status: 'Final Quality Clearance Received', owner: 'Quality Team (Third Party)' },
  { status: 'Customer Walkthrough Pending', owner: 'Project Manager' },
  { status: 'Customer Acceptance Received', owner: 'CRM / PM' },
  { status: 'Final Settlement In Progress', owner: 'Finance' },
  { status: 'Ready for Handover', owner: 'Project Management' },
  { status: 'Project Handed Over', owner: 'Project Management' },
  { status: 'Warranty Support Active', owner: 'Customer Support' },
  { status: 'Project Closed', owner: 'Project Management' },
] as const

export type CrmStatus = typeof CRM_STATUSES[number]['status']

export const statusOwner = (status: CrmStatus) => CRM_STATUSES.find(item => item.status === status)!.owner

// --- Mandatory project management documentation --------------------------------------------------

export const MANDATORY_DOCUMENTS = [
  'Architecture to Project Management Handover Checklist', 'Project Kickoff Meeting Minutes', 'Project Management Plan', 'Baseline Construction Schedule',
  'Construction Readiness Checklist', 'Inspection and Test Plan (ITP)', 'Material Approval Register', 'Daily Progress Report (DPR)',
  'Weekly Progress Report (WPR)', 'Monthly Progress Report (MPR)', 'Site Inspection Report', 'Work Inspection Request (WIR)',
  'Material Inspection Request (MIR)', 'Stage-wise Quality Checklist', 'Quality Test Report Register', 'Non-Conformance Report (NCR)',
  'Corrective Action Tracker', 'Site Safety Observation Register', 'Planned vs Actual Progress Tracker', 'Milestone Completion Verification Form',
  'Milestone Payment Recommendation Form', 'Design Change Request Form', 'Additional Work / Variation Order Form', 'Project Risk Register',
  'Customer Communication Tracker', 'Customer Escalation Tracker', 'Final Quality Inspection Checklist', 'Snag List & Rectification Tracker',
  'Customer Final Acceptance Form', 'Final Financial Reconciliation Statement', 'Project Handover Checklist', 'Final Project Handover Certificate',
  'Customer Satisfaction Survey', 'Warranty & Defect Liability Register', 'Post-Construction Service Request Tracker',
] as const

/** Defect liability period from the handover to the customer (default, decided 2026-12-01). */
export const DEFECT_LIABILITY_MONTHS = 12

export function answerOk(answer: Answer | undefined, allowNA?: boolean) {
  return answer === 'Yes' || (!!allowNA && answer === 'N/A')
}
