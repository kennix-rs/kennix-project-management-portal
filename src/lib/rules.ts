/**
 * Quality & Project Management rules, shared by the service (which enforces them) and the screens
 * (which explain them). The flow is the "KENNIX – Project Management Master Process Flow": 14 stages,
 * three of them with parallel parts (3A/3B, 6A–6D, 12A/12B), and 4 approval checkpoints. Stages 5 to 8
 * repeat for every construction stage. A project moves forward only: a stage opens once everything
 * before it is done, and a done stage is frozen.
 */
import {
  type CheckItem, CONSTRUCTION_STAGES, constructionStage, type CrmStatus, DEFECT_LIABILITY_MONTHS, FINAL_INSPECTION, FINAL_SETTLEMENT_PERCENT, INITIAL_PERCENT,
  HANDOVER_CHECKLIST, HANDOVER_KIT, KICKOFF_ATTENDEES, MANDATORY_DOCUMENTS, READINESS_CHECKLIST, stageChecklist, stageWorks, statusOwner, WALKTHROUGH_ACTIVITIES,
} from './checklists'
import { addMonths, formatINR, isValidDate, parseAmount, timeOf, today } from './utils'
import type {
  Answer, ConstructionStageId, Inspection, NonConformance, PhaseId, Project, ProjectManagementState, SignedCheckpointId, StepId, User,
} from '../types'

// --- Phases --------------------------------------------------------------------------------------

export type PipelineGroup = 'Handover & kickoff' | 'Planning & site readiness' | 'Construction' | 'Completion & snags' | 'Acceptance & settlement' | 'Handover & warranty'

export interface Phase {
  id: PhaseId
  /** "Stage 3", "Stages 5–8" or "Checkpoint 1". */
  label: string
  title: string
  /** Who does the work, as the master flow and the CRM status table say. */
  team: string
  steps: StepId[]
  checkpoint?: SignedCheckpointId
  group: PipelineGroup
}

export const PHASES: Phase[] = [
  { id: 'p1', label: 'Stage 1', title: 'Project Handover from Architecture & CRM', team: 'Project Manager', steps: ['s1'], group: 'Handover & kickoff' },
  { id: 'p2', label: 'Stage 2', title: 'Project Manager Allocation & Kickoff Meeting', team: 'Project Management Head · Customer, Contractor, Architect and Project Manager', steps: ['s2'], group: 'Handover & kickoff' },
  { id: 'p3', label: 'Stage 3', title: 'Construction Planning & Scheduling · Quality Inspection & Monitoring Plan', team: 'Project Manager · Quality Engineer', steps: ['s3a', 's3b'], group: 'Planning & site readiness' },
  { id: 'p4', label: 'Stage 4', title: 'Site Readiness & Contractor Mobilization', team: 'Contractor / PM', steps: ['s4'], group: 'Planning & site readiness' },
  { id: 'cp1', label: 'Checkpoint 1', title: 'Construction Commencement Clearance', team: 'Head of Project Management', steps: [], checkpoint: 'cp1', group: 'Planning & site readiness' },
  { id: 'construction', label: 'Stages 5–8', title: 'Construction cycle: execution, monitoring, stage-wise quality verification (checkpoint 2), milestone payment, change management', team: 'Contractor · Project Manager · Quality Engineer · Finance', steps: [], group: 'Construction' },
  { id: 'p9', label: 'Stage 9', title: 'Construction Completion & Internal Inspection', team: 'Quality Engineer', steps: ['s9'], group: 'Completion & snags' },
  { id: 'p10', label: 'Stage 10', title: 'Snag List Preparation & Defect Rectification', team: 'Contractor rectification · KENNIX reinspection', steps: ['s10'], group: 'Completion & snags' },
  { id: 'cp3', label: 'Checkpoint 3', title: 'Final Quality & Completion Clearance', team: 'Quality Engineer', steps: [], checkpoint: 'cp3', group: 'Completion & snags' },
  { id: 'p11', label: 'Stage 11', title: 'Customer Walkthrough & Final Inspection', team: 'Project Manager · Customer · Contractor', steps: ['s11'], group: 'Acceptance & settlement' },
  { id: 'p12', label: 'Stage 12', title: 'Final Financial Reconciliation · Completion & Handover Documentation', team: 'Finance · Project Manager', steps: ['s12a', 's12b'], group: 'Acceptance & settlement' },
  { id: 'cp4', label: 'Checkpoint 4', title: 'Customer Acceptance & Handover Readiness', team: 'Head of Project Management', steps: [], checkpoint: 'cp4', group: 'Acceptance & settlement' },
  { id: 'p13', label: 'Stage 13', title: 'Final Project Handover to Customer', team: 'Project Management · Customer · Contractor', steps: ['s13'], group: 'Handover & warranty' },
  { id: 'p14', label: 'Stage 14', title: 'Post-Construction & Warranty Support', team: 'Customer Support', steps: [], group: 'Handover & warranty' },
]

export const PIPELINE_GROUPS: PipelineGroup[] = ['Handover & kickoff', 'Planning & site readiness', 'Construction', 'Completion & snags', 'Acceptance & settlement', 'Handover & warranty']

export const phaseById = (id: PhaseId) => PHASES.find(phase => phase.id === id)!

/** The four parts of stage 6 and stages 7–8 of the cycle, as the master flow names them. */
export const CYCLE_PARTS = [
  { code: '5', title: 'Construction Execution by Contractor', text: 'As per approved drawings, specifications and schedule.' },
  { code: '6A', title: 'Progress & Timeline Monitoring', text: 'Daily, weekly and monthly progress reports; planned vs actual.' },
  { code: '6B', title: 'Material & Workmanship Quality Inspection', text: 'Material inspection requests, work inspection requests, test reports, safety observations.' },
  { code: '6C', title: 'Budget & Payment Monitoring', text: 'Contract value, variations, milestone payments.' },
  { code: '6D', title: 'Customer Communication & Reporting', text: 'Every contact with the customer and the reports shared.' },
  { code: 'CP2', title: 'Stage-wise Quality & Milestone Verification', text: 'The Quality Engineer clears each construction stage.' },
  { code: '7', title: 'Milestone Payment Request', text: 'Requested from the customer when the Quality Engineer clears the stage; Finance collects it and the next stage starts once Finance confirms it.' },
  { code: '8', title: 'Change Management & Escalation Resolution', text: 'Continuous throughout construction.' },
] as const

// --- Stage fields --------------------------------------------------------------------------------

/** 'quality-engineer' is a choice of the Quality team's members. */
export type FieldKind = 'text' | 'textarea' | 'amount' | 'date' | 'datetime' | 'select' | 'file' | 'quality-engineer'

export interface StepField {
  key: string
  label: string
  kind: FieldKind
  required?: boolean
  options?: readonly string[]
  hint?: string
  placeholder?: string
  /** A recorded fact: the date or time can't be in the future. */
  past?: boolean
  /** Values that can't move the project on; the message explains why. */
  blocking?: readonly string[]
  blockingMessage?: string
}

/** Finance completes stage 12A in its own portal (CRM corrections 2): nobody here records it. */
export type Doer = 'pm' | 'quality' | 'pm-or-quality' | 'finance'

export interface StepDef {
  id: StepId
  /** "3A", "12B"… */
  code: string
  title: string
  team: string
  description: string
  fields: StepField[]
  checklist?: CheckItem[]
  checklistTitle?: string
  /** A "No" answer is allowed (it becomes a snag) as long as it has a comment. */
  noAllowed?: boolean
  /** Who records it: the project manager (or the Head), the Quality Engineer, or either. */
  doer: Doer
  /** The mandatory documents this step produces. */
  documents: string[]
  /** A part of the same stage that must be done first (3B waits for 3A: the plan and schedule come first). */
  after?: StepId
}

export const STEPS: StepDef[] = [
  { id: 's1', code: '1', title: 'Project Handover from Architecture & CRM', team: 'Project Manager', doer: 'pm', documents: ['Architecture to Project Management Handover Checklist'],
    description: 'Complete project documentation and requirement verification: check every document Architecture handed over at the joint meeting.',
    checklist: HANDOVER_CHECKLIST, checklistTitle: 'Architecture to Project Management Handover Checklist', fields: [
      { key: 'verifiedOn', label: 'Verified on', kind: 'date', required: true, past: true },
      { key: 'checklistFile', label: 'Signed handover checklist', kind: 'file', required: true, hint: 'Architecture to Project Management Handover Checklist' },
      { key: 'remarks', label: 'Remarks', kind: 'textarea', placeholder: 'Anything to follow up with Architecture' },
    ] },
  { id: 's2', code: '2', title: 'Project Manager Allocation & Kickoff Meeting', team: 'Project Management Head · Project Manager', doer: 'pm', documents: ['Project Kickoff Meeting Minutes'],
    description: 'The Head of Project Management allocates the project manager; the project manager then holds the kickoff meeting with the customer, the contractor and the architect.',
    checklist: KICKOFF_ATTENDEES, checklistTitle: 'At the kickoff meeting', fields: [
      { key: 'meetingAt', label: 'Kickoff meeting held on', kind: 'datetime', required: true, past: true },
      { key: 'minutes', label: 'Project Kickoff Meeting Minutes', kind: 'file', required: true },
      { key: 'decisions', label: 'Key decisions and next steps', kind: 'textarea', required: true, placeholder: 'Scope confirmed, site access, reporting, first milestones' },
      { key: 'customerUpdates', label: 'How the customer gets updates', kind: 'select', required: true, options: ['Weekly report on WhatsApp', 'Weekly report by email', 'Weekly call and monthly report'] },
    ] },
  { id: 's3a', code: '3A', title: 'Construction Planning & Scheduling', team: 'Project Manager', doer: 'pm', documents: ['Project Management Plan', 'Baseline Construction Schedule', 'Project Risk Register'],
    description: 'The Project Management Plan and the Baseline Construction Schedule: planned start and finish for every construction stage, and the risks to watch.',
    fields: [
      { key: 'plan', label: 'Project Management Plan', kind: 'file', required: true },
      { key: 'constructionStart', label: 'Planned construction start', kind: 'date', required: true },
      { key: 'scheduleFile', label: 'Baseline Construction Schedule', kind: 'file', required: true },
    ] },
  { id: 's3b', code: '3B', title: 'Quality Inspection & Monitoring Plan', team: 'Quality Engineer', doer: 'pm-or-quality', after: 's3a', documents: ['Inspection and Test Plan (ITP)'],
    description: 'The Inspection and Test Plan with the 11 mandatory hold points, and the three-level quality control system for this project.',
    fields: [
      { key: 'itp', label: 'Inspection and Test Plan (ITP)', kind: 'file', required: true },
      { key: 'qualityEngineer', label: 'KENNIX Quality Engineer (Level 2)', kind: 'quality-engineer', required: true },
      { key: 'consultant', label: 'Technical consultant / third-party auditor (Level 3)', kind: 'text', required: true, placeholder: 'Firm and engineer' },
      { key: 'lab', label: 'Testing laboratory', kind: 'text', required: true, placeholder: 'For cube, steel, soil and other tests' },
      { key: 'holdPoints', label: 'Mandatory quality hold points', kind: 'select', required: true, options: ['All 11 hold points are in the ITP'] },
      { key: 'notes', label: 'Notes', kind: 'textarea' },
    ] },
  { id: 's4', code: '4', title: 'Site Readiness & Contractor Mobilization', team: 'Contractor / PM', doer: 'pm', documents: ['Construction Readiness Checklist', 'Site Inspection Report'],
    description: 'Site inspection, resources, permissions and safety readiness, checked with the contractor.',
    checklist: READINESS_CHECKLIST, checklistTitle: 'Construction Readiness Checklist', fields: [
      { key: 'inspectedOn', label: 'Site inspected on', kind: 'date', required: true, past: true },
      { key: 'report', label: 'Site Inspection Report', kind: 'file', required: true },
      { key: 'siteEngineer', label: 'Contractor’s site engineer', kind: 'text', required: true },
      { key: 'labour', label: 'Labour mobilised', kind: 'text', required: true, placeholder: 'e.g. 18 workers, 1 mixer, 1 vibrator' },
      { key: 'notes', label: 'Notes', kind: 'textarea' },
    ] },
  { id: 's9', code: '9', title: 'Construction Completion & Internal Inspection', team: 'Quality Engineer', doer: 'quality', noAllowed: true, documents: ['Final Quality Inspection Checklist'],
    description: 'Once every construction stage is cleared, the Quality Engineer inspects the finished building against the Final Quality Inspection Checklist. Every “No” must be explained; it goes on the snag list at stage 10.',
    checklist: FINAL_INSPECTION, checklistTitle: 'Final Quality Inspection Checklist', fields: [
      { key: 'inspectedOn', label: 'Inspected on', kind: 'date', required: true, past: true },
      { key: 'consultant', label: 'Hold point 11 inspected by (Level 3)', kind: 'text', required: true, placeholder: 'Technical consultant or third-party auditor' },
      { key: 'structuralReport', label: 'Final structural / technical inspection report', kind: 'file', required: true },
      { key: 'hp11', label: 'Hold point 11: Final Structural or Technical Inspection', kind: 'select', required: true, options: ['Passed', 'Not passed'], blocking: ['Not passed'], blockingMessage: 'Hold point 11 must pass before completion clearance: rectify and inspect again' },
    ] },
  { id: 's10', code: '10', title: 'Snag List Preparation & Defect Rectification', team: 'Contractor rectification · KENNIX reinspection', doer: 'pm', documents: ['Snag List & Rectification Tracker'],
    description: 'KENNIX prepares the Snag List, assigns responsibility to the Contractor, tracks rectification and reinspects. Each snag has an owner, a target date, before-and-after photographs and reinspection evidence.',
    fields: [
      { key: 'closureReport', label: 'Snag List closure report', kind: 'file', required: true },
      { key: 'notes', label: 'Notes', kind: 'textarea' },
    ] },
  { id: 's11', code: '11', title: 'Customer Walkthrough & Final Inspection', team: 'Project Manager · Customer · Contractor', doer: 'pm', documents: ['Customer Final Acceptance Form'],
    description: 'A joint walkthrough with the Customer and the Contractor once the internal inspection and the rectifications are done. Expected output: the Customer Final Inspection & Acceptance Form.',
    checklist: WALKTHROUGH_ACTIVITIES, checklistTitle: 'Walkthrough activities', fields: [
      { key: 'walkthroughAt', label: 'Walkthrough held on', kind: 'datetime', required: true, past: true },
      { key: 'observations', label: 'Customer observations', kind: 'textarea', placeholder: 'Additional observations; defects go on the snag list' },
      { key: 'acceptedOn', label: 'Customer accepted on', kind: 'date', required: true, past: true },
      { key: 'acceptanceForm', label: 'Customer Final Inspection & Acceptance Form', kind: 'file', required: true },
      { key: 'handoverDate', label: 'Final handover date', kind: 'date', required: true },
    ] },
  { id: 's12a', code: '12A', title: 'Final Financial Reconciliation', team: 'Finance', doer: 'finance', documents: ['Final Financial Reconciliation Statement'],
    description: 'Contract value with the approved variations against everything received: the initial 20%, every milestone and the final settlement.',
    fields: [
      { key: 'statement', label: 'Final Financial Reconciliation Statement', kind: 'file', required: true },
      { key: 'notes', label: 'Notes', kind: 'textarea' },
    ] },
  { id: 's12b', code: '12B', title: 'Completion & Handover Documentation', team: 'Project Manager', doer: 'pm', documents: ['Project Handover Checklist'],
    description: 'The Customer Handover Kit: the customer receives not only the completed house but also the complete project documentation.',
    checklist: HANDOVER_KIT, checklistTitle: 'Customer Handover Kit (ready)', fields: [
      { key: 'handoverChecklist', label: 'Project Handover Checklist', kind: 'file', required: true },
    ] },
  { id: 's13', code: '13', title: 'Final Project Handover to Customer', team: 'Project Management · Customer · Contractor', doer: 'pm', documents: ['Final Project Handover Certificate', 'Customer Satisfaction Survey'],
    description: 'Keys, documents, warranties and customer acceptance. The Final Project Handover Certificate is signed by the relevant parties in accordance with the Tri-Party Agreement.',
    fields: [
      { key: 'handedOverOn', label: 'Handed over on', kind: 'date', required: true, past: true },
      { key: 'keySets', label: 'Key sets handed over', kind: 'text', required: true, placeholder: 'e.g. 3 sets (main door, gate, terrace)' },
      { key: 'kitHandedOver', label: 'Customer Handover Kit given to the customer', kind: 'select', required: true, options: ['Yes, all items'] },
      { key: 'warranties', label: 'Warranties explained', kind: 'select', required: true, options: ['Yes'] },
      { key: 'customerSigned', label: 'Certificate signed by the customer', kind: 'date', required: true, past: true },
      { key: 'contractorSigned', label: 'Certificate signed by the contractor', kind: 'date', required: true, past: true },
      { key: 'kennixSigned', label: 'Certificate signed by KENNIX', kind: 'date', required: true, past: true },
      { key: 'certificate', label: 'Final Project Handover Certificate (signed)', kind: 'file', required: true },
      { key: 'rating', label: 'Customer Satisfaction Survey: overall rating', kind: 'select', required: true, options: ['5 · Excellent', '4 · Good', '3 · Average', '2 · Poor', '1 · Very poor'] },
      { key: 'feedbackForm', label: 'Customer Feedback Form', kind: 'file', required: true },
      { key: 'feedback', label: 'Customer’s comments', kind: 'textarea' },
    ] },
]

export const stepById = (id: StepId) => STEPS.find(step => step.id === id)!

// --- Checkpoints ---------------------------------------------------------------------------------

export interface CheckpointRule {
  id: SignedCheckpointId
  signer: 'head' | 'quality_engineer'
  /** What signing off means. */
  clears: string
}

export const CHECKPOINTS: Record<SignedCheckpointId, CheckpointRule> = {
  cp1: { id: 'cp1', signer: 'head', clears: 'Construction can start: handover verified, kickoff held, schedule and quality plan approved, site ready.' },
  cp3: { id: 'cp3', signer: 'quality_engineer', clears: 'Final quality and completion clearance: the building passed the final inspection and every snag is closed.' },
  cp4: { id: 'cp4', signer: 'head', clears: 'Customer acceptance and handover readiness: accepted, settled and documented.' },
}

export const signerLabel = (checkpoint: SignedCheckpointId) => CHECKPOINTS[checkpoint].signer === 'head' ? 'the Head of Project Management' : 'the Quality Engineer'

// --- Progress ------------------------------------------------------------------------------------

export function isStepDone(project: Project, step: StepId) {
  return !!project.steps[step]?.completedAt
}

export function isCheckpointDone(project: Project, checkpoint: SignedCheckpointId) {
  return !!project.checkpoints[checkpoint]?.signedOff
}

/** Finance has confirmed the stage's milestone payment (CRM corrections 2, item 19). */
export function isMilestonePaid(project: Project, stage: ConstructionStageId) {
  return !!project.construction.stages[stage]?.milestone.received
}

/**
 * A construction stage is through the cycle once it is cleared (checkpoint 2) and Finance has confirmed its
 * milestone payment. A stage whose next stage had started before Finance confirmed payments counts as done too.
 */
export function isConstructionStageDone(project: Project, stage: ConstructionStageId) {
  const record = project.construction.stages[stage]
  if (!record?.cleared) return false
  if (isMilestonePaid(project, stage)) return true
  const index = CONSTRUCTION_STAGES.findIndex(item => item.id === stage)
  const next = CONSTRUCTION_STAGES[index + 1]
  return !!next && !!project.construction.stages[next.id]?.startedAt
}

export function isConstructionDone(project: Project) {
  return CONSTRUCTION_STAGES.every(stage => isConstructionStageDone(project, stage.id))
}

export function isPhaseDone(project: Project, phase: Phase) {
  if (phase.id === 'construction') return isConstructionDone(project)
  if (phase.id === 'p14') return !!project.closed
  if (phase.checkpoint) return isCheckpointDone(project, phase.checkpoint)
  return phase.steps.every(step => isStepDone(project, step))
}

/** The first phase not done yet, or null once the project is closed. */
export function currentPhase(project: Project): Phase | null {
  return PHASES.find(phase => !isPhaseDone(project, phase)) ?? null
}

/** True when `step` belongs to the phase the project is at, so it can be worked on now. */
export function isStepOpen(project: Project, step: StepId) {
  const phase = currentPhase(project)
  return !!phase && phase.steps.includes(step) && !isStepDone(project, step) && !waitingFor(project, step)
}

/** The part of the stage this step waits for, while it isn't done (3B waits for 3A). */
export function waitingFor(project: Project, step: StepId): StepDef | null {
  const after = stepById(step).after
  return after && !isStepDone(project, after) ? stepById(after) : null
}

/** Has the project reached (or passed) this phase? */
export function hasReached(project: Project, phaseId: PhaseId) {
  const phase = currentPhase(project)
  return !phase || PHASES.indexOf(phase) >= PHASES.findIndex(item => item.id === phaseId)
}

export function isPastPhase(project: Project, phaseId: PhaseId) {
  const phase = currentPhase(project)
  return !phase || PHASES.indexOf(phase) > PHASES.findIndex(item => item.id === phaseId)
}

/** Progress for the bar: 13 phases outside construction, 9 construction stages and the closure. */
export function percentDone(project: Project) {
  const outside = PHASES.filter(phase => phase.id !== 'construction')
  const units = outside.length + CONSTRUCTION_STAGES.length
  const done = outside.filter(phase => isPhaseDone(project, phase)).length + CONSTRUCTION_STAGES.filter(stage => isConstructionStageDone(project, stage.id)).length
  return Math.round((done / units) * 100)
}

/** When the current phase opened: the latest completion so far, or when the project was received. */
export function phaseOpenedAt(project: Project) {
  const times = [
    project.receivedAt,
    ...Object.values(project.steps).map(step => step?.completedAt ?? ''),
    ...Object.values(project.checkpoints).map(checkpoint => checkpoint?.signedOff?.at ?? ''),
    project.construction.startedAt ?? '',
    ...Object.values(project.construction.stages).flatMap(stage => [stage?.startedAt ?? '', stage?.cleared?.at ?? '', stage?.milestone.recommended?.at ?? '']),
    project.warranty?.at ?? '',
  ].filter(Boolean)
  return times.sort().at(-1)!
}

// --- Construction cycle (stages 5–8) -----------------------------------------------------------

export type ConstructionStageState = 'Not started' | 'In progress' | 'Inspection pending' | 'Rectification pending' | 'Payment with Finance' | 'Paid'

export function latestInspection(project: Project, stage: ConstructionStageId): Inspection | undefined {
  return project.construction.stages[stage]?.inspections.at(-1)
}

export function openNcr(project: Project, stage: ConstructionStageId): NonConformance | undefined {
  return project.ncrs.find(ncr => ncr.stage === stage && !ncr.closed)
}

/** The contractor's works for a stage not yet recorded as done (item 17): the inspection request waits for them. */
export function worksMissing(project: Project, stage: ConstructionStageId): string[] {
  const done = project.construction.stages[stage]?.works ?? {}
  return stageWorks(stage).filter(item => !done[item.key]).map(item => `Work done: ${item.label}`)
}

/** Why the project manager can't change the works done for a stage now, or '' when they can. */
export function worksLocked(project: Project, stage: ConstructionStageId): string {
  const record = project.construction.stages[stage]
  if (currentPhase(project)?.id !== 'construction') return 'This is part of the construction cycle (stages 5–8), which is not open for this project'
  if (!record?.startedAt) return 'Start the stage first'
  if (record.cleared) return 'The stage is cleared; its works are final'
  if (record.inspections.some(item => !item.result)) return 'The inspection request is with the Quality Engineer'
  if (openNcr(project, stage)) return 'An NCR is open: record the rectification instead'
  return ''
}

export function constructionStageState(project: Project, stage: ConstructionStageId): ConstructionStageState {
  const record = project.construction.stages[stage]
  if (!record?.startedAt) return 'Not started'
  if (record.milestone.received) return 'Paid'
  if (record.cleared) return 'Payment with Finance'
  const ncr = openNcr(project, stage)
  if (ncr && !ncr.rectified) return 'Rectification pending'
  const latest = latestInspection(project, stage)
  if (latest && !latest.result) return 'Inspection pending'
  return 'In progress'
}

/** The construction stage the cycle is on: the first one not yet cleared and paid. */
export function currentConstructionStage(project: Project) {
  return CONSTRUCTION_STAGES.find(stage => !isConstructionStageDone(project, stage.id)) ?? null
}

/** Why a construction stage can't start now (empty: it can). */
export function stageStartMissing(project: Project, stage: ConstructionStageId): string[] {
  if (currentPhase(project)?.id !== 'construction') return ['Construction opens after checkpoint 1 (construction commencement clearance)']
  if (!project.construction.startedAt) return ['Record that construction has started']
  if (project.construction.stages[stage]?.startedAt) return [`${constructionStage(stage).title} has already started`]
  const index = CONSTRUCTION_STAGES.findIndex(item => item.id === stage)
  const previous = CONSTRUCTION_STAGES[index - 1]
  if (previous && !project.construction.stages[previous.id]?.cleared) return [`${previous.title}: quality clearance (checkpoint 2)`]
  if (previous && !isMilestonePaid(project, previous.id)) return [`${previous.title}: Finance to confirm the customer’s ${previous.percent}% payment`]
  return []
}

/** The stage-wise quality checklist answers a Quality Engineer must give, and what is missing. */
export function inspectionMissing(stage: ConstructionStageId, answers: Record<string, { answer?: Answer; comment?: string }>, ncr?: { correctiveAction: string; dueOn: string }) {
  const missing: string[] = []
  const items = stageChecklist(stage)
  for (const item of items) {
    const entry = answers[item.key]
    if (!entry?.answer) missing.push(item.label)
    else if (entry.answer === 'No' && !entry.comment?.trim()) missing.push(`${item.label}: say what is wrong`)
  }
  const failed = items.some(item => answers[item.key]?.answer === 'No')
  if (failed && ncr) {
    if (ncr.correctiveAction.trim().length < 5) missing.push('Corrective action for the contractor')
    if (!isValidDate(ncr.dueOn)) missing.push('Rectify by (date)')
  }
  return missing
}

// --- Gates ---------------------------------------------------------------------------------------

/** What a stage still needs before it can be marked done. Empty means it can. */
export function stepMissing(project: Project, step: StepId, data: Record<string, string> = project.steps[step]?.data ?? {}, at: string = today()): string[] {
  const def = stepById(step)
  const missing = [...fieldsMissing(def.fields, data, at), ...checklistMissing(def, data)]
  switch (step) {
    case 's2':
      if (!project.allocation) missing.unshift('The Head of Project Management allocates the project manager')
      break
    case 's3a': {
      missing.push(...scheduleMissing(data))
      if (!project.risks.length) missing.push('At least one risk in the Project Risk Register')
      break
    }
    case 's3b':
      break
    case 's9': {
      if (pendingChanges(project).length) missing.push('Decide every open change request (approved change requests reconciled)')
      if (project.ncrs.some(ncr => !ncr.closed)) missing.push('Close every non-conformance report')
      break
    }
    case 's10': {
      for (const item of finalInspectionNoItems(project)) {
        if (!project.snags.some(snag => snag.checklistItem === item.key)) missing.push(`A snag for “${item.label}”`)
      }
      const open = project.snags.filter(snag => snag.source === 'Final inspection' && snag.status !== 'Closed')
      if (open.length) missing.push(`${open.length} snag${open.length > 1 ? 's' : ''} still open (${open.map(snag => snag.id).join(', ')})`)
      break
    }
    case 's11': {
      const walk = project.snags.filter(snag => snag.source === 'Customer walkthrough')
      const open = walk.filter(snag => snag.status !== 'Closed')
      if (open.length) missing.push(`Rectify and reinspect the customer’s defects (${open.map(snag => snag.id).join(', ')})`)
      if (walk.length && data.W9 !== 'Yes') missing.push('Final reinspection: needed because the customer found defects')
      if (data.acceptedOn && data.walkthroughAt && timeOf(data.acceptedOn) < timeOf(data.walkthroughAt.slice(0, 10))) missing.push('Customer accepted on: on or after the walkthrough')
      if (data.handoverDate && data.acceptedOn && data.handoverDate < data.acceptedOn) missing.push('Final handover date: on or after the acceptance')
      break
    }
    case 's12a': {
      const money = moneySummary(project)
      const unpaid = CONSTRUCTION_STAGES.filter(stage => !project.construction.stages[stage.id]?.milestone.received)
      if (unpaid.length) missing.push(`Milestone payments still to receive: ${unpaid.map(stage => stage.title).join(', ')}`)
      if (pendingChanges(project).length) missing.push('Decide every open change request')
      if (money.balance > 0) missing.push(`${formatINR(money.balance)} still to receive (final settlement)`)
      break
    }
    case 's13': {
      const handoverDate = project.steps.s11?.data.handoverDate
      if (data.handedOverOn && handoverDate && data.handedOverOn < handoverDate) missing.push(`Handed over on: not before the agreed handover date (${handoverDate})`)
      break
    }
    default:
      break
  }
  return missing
}

function fieldsMissing(fields: StepField[], data: Record<string, string>, at: string) {
  const missing: string[] = []
  for (const field of fields) {
    const value = (data[field.key] ?? '').trim()
    if (field.required && !value) { missing.push(field.label); continue }
    if (!value) continue
    if (field.kind === 'amount' && parseAmount(value) <= 0) missing.push(`${field.label} (a number above 0)`)
    if ((field.kind === 'date' || field.kind === 'datetime') && !isValidDate(value)) missing.push(`${field.label} (a valid date)`)
    else if (field.past && field.kind === 'date' && value > at) missing.push(`${field.label}: can’t be in the future`)
    else if (field.past && field.kind === 'datetime' && today(new Date(value)) > at) missing.push(`${field.label}: can’t be in the future`)
  }
  return missing
}

/** Every checklist item answered; "No" only where the step allows it (with a comment). */
function checklistMissing(def: StepDef, data: Record<string, string>) {
  if (!def.checklist) return []
  const missing: string[] = []
  for (const item of def.checklist) {
    const answer = data[item.key] as Answer | undefined
    if (!answer) missing.push(item.label)
    else if (answer === 'N/A' && !item.allowNA) missing.push(`${item.label} (not optional)`)
    else if (answer === 'No') {
      if (!def.noAllowed) missing.push(`${item.label} (marked No)`)
      else if (!(data[`${item.key}_note`] ?? '').trim()) missing.push(`${item.label}: say what is wrong`)
    }
  }
  return missing
}

/** The planned dates for each construction stage, in order. */
export function scheduleMissing(data: Record<string, string>) {
  const missing: string[] = []
  let previousStart = data.constructionStart ?? ''
  for (const stage of CONSTRUCTION_STAGES) {
    const start = data[`${stage.id}Start`] ?? ''
    const finish = data[`${stage.id}Finish`] ?? ''
    if (!start || !finish) { missing.push(`${stage.title}: planned start and finish`); continue }
    if (finish < start) missing.push(`${stage.title}: finish on or after the start`)
    if (previousStart && start < previousStart) missing.push(`${stage.title}: starts on or after ${stage.id === 'foundation' ? 'the construction start' : 'the stage before it'}`)
    previousStart = start
  }
  return missing
}

/** The planned completion date: the last stage's planned finish. */
export function plannedCompletion(project: Project) {
  return project.steps.s3a?.data.finishingFinish ?? ''
}

/** A value that stops the project (e.g. hold point 11 not passed); the message explains why. */
export function stepBlocker(step: StepId, data: Record<string, string>) {
  const field = stepById(step).fields.find(item => item.blocking?.includes(data[item.key] ?? ''))
  return field?.blockingMessage
}

/** Final inspection items answered "No": each needs a snag at stage 10. */
export function finalInspectionNoItems(project: Project) {
  const data = project.steps.s9?.data ?? {}
  return FINAL_INSPECTION.filter(item => data[item.key] === 'No')
}

// --- Checkpoints ---------------------------------------------------------------------------------

/** The checks a checkpoint stands on, shown on the checkpoint and enforced before sign-off is asked. */
export function checkpointChecks(project: Project, checkpoint: SignedCheckpointId) {
  switch (checkpoint) {
    case 'cp1': return [
      { label: 'Handover documents verified (stage 1)', ok: isStepDone(project, 's1') },
      { label: 'Project manager allocated, kickoff held (stage 2)', ok: isStepDone(project, 's2') },
      { label: 'Baseline construction schedule approved (stage 3A)', ok: isStepDone(project, 's3a') },
      { label: 'Inspection and Test Plan in place (stage 3B)', ok: isStepDone(project, 's3b') },
      { label: 'Site ready, contractor mobilised (stage 4)', ok: isStepDone(project, 's4') },
      { label: 'No open high-severity safety observation', ok: !project.safety.some(item => !item.closed && item.severity === 'High') },
    ]
    case 'cp3': return [
      { label: 'Final quality inspection done (stage 9)', ok: isStepDone(project, 's9') },
      { label: 'Hold point 11 passed', ok: project.steps.s9?.data.hp11 === 'Passed' },
      { label: 'Every snag closed after reinspection (stage 10)', ok: isStepDone(project, 's10') && project.snags.every(snag => snag.status === 'Closed') },
      { label: 'No open non-conformance report', ok: project.ncrs.every(ncr => !!ncr.closed) },
    ]
    case 'cp4': return [
      { label: 'Customer acceptance received (stage 11)', ok: isStepDone(project, 's11') },
      { label: 'Final financial reconciliation done (stage 12A)', ok: isStepDone(project, 's12a') },
      { label: 'Handover documentation ready (stage 12B)', ok: isStepDone(project, 's12b') },
      { label: 'No open snag', ok: project.snags.every(snag => snag.status === 'Closed') },
      { label: 'No open customer escalation', ok: project.escalations.every(item => !!item.resolved) },
      { label: 'NOC signed by Finance (no dues)', ok: !!project.noc },
    ]
  }
}

export function checkpointMissing(project: Project, checkpoint: SignedCheckpointId) {
  return checkpointChecks(project, checkpoint).filter(check => !check.ok).map(check => check.label)
}

/** Nobody signs off their own project; the Head signs off checkpoints 1 and 4, the Quality Engineer checkpoint 3. */
export function canSignOff(user: User, project: Project, checkpoint: SignedCheckpointId) {
  return user.id !== project.projectManagerId && user.role === CHECKPOINTS[checkpoint].signer
}

export function awaitingSignOff(project: Project): SignedCheckpointId | null {
  const phase = currentPhase(project)
  const record = phase?.checkpoint ? project.checkpoints[phase.checkpoint] : undefined
  return phase?.checkpoint && record?.requested && !record.signedOff ? phase.checkpoint : null
}

// --- Money ---------------------------------------------------------------------------------------

/**
 * Amounts belong to Finance (CRM corrections 2, item 18): the API never sends them to the team, and no screen of
 * this portal shows them. The preview's data keeps them only so the backend's demo is the same story.
 */
export const contractBase = (project: Project) => project.handover.finalQuotation.amount ?? 0

/** The 20% initial payment was received before the handover (Architecture stage 12, confirmed by Finance). */
export function initialPaid(project: Project) {
  const initial = project.handover.initialPayment
  return initial.paid ?? ((initial.due ?? 0) > 0 && (initial.received ?? 0) >= (initial.due ?? 0))
}

/** Construction stages cleared whose milestone payment Finance hasn't confirmed yet. */
export function paymentsWithFinance(project: Project) {
  return CONSTRUCTION_STAGES.filter(stage => constructionStageState(project, stage.id) === 'Payment with Finance' && !isConstructionStageDone(project, stage.id))
}

/** A payment the project is waiting for Finance to confirm: a cleared stage's milestone, or the final settlement. */
export function waitingForFinance(project: Project) {
  return paymentsWithFinance(project).length > 0 || (isStepDone(project, 's11') && !isStepDone(project, 's12a')) || (isStepDone(project, 's12a') && !project.noc && !isCheckpointDone(project, 'cp4'))
}

/** The share of the contract Finance has confirmed: 20% before the handover, then each paid milestone. */
export function paidPercent(project: Project) {
  return (initialPaid(project) ? INITIAL_PERCENT : 0) + CONSTRUCTION_STAGES.filter(stage => isMilestonePaid(project, stage.id)).reduce((total, stage) => total + stage.percent, 0)
    + (isStepDone(project, 's12a') ? FINAL_SETTLEMENT_PERCENT : 0)
}

/** The payment the customer makes next, as a percentage, and what it waits for. */
export function nextPayment(project: Project): { title: string; percent: number; status: string } | null {
  const waiting = paymentsWithFinance(project)[0]
  if (waiting) return { title: `${waiting.title} milestone`, percent: waiting.percent, status: 'Requested from the customer; Finance is collecting it' }
  const upcoming = CONSTRUCTION_STAGES.find(stage => !isMilestonePaid(project, stage.id) && !isConstructionStageDone(project, stage.id))
  if (upcoming) return { title: `${upcoming.title} milestone`, percent: upcoming.percent, status: `Due when the Quality Engineer clears ${upcoming.title}` }
  if (!isStepDone(project, 's12a')) return { title: 'Final settlement (plus approved variations)', percent: FINAL_SETTLEMENT_PERCENT, status: isStepDone(project, 's11') ? 'Requested from the customer; Finance is collecting it' : 'Due after the customer’s acceptance (stage 11)' }
  return null
}

export function milestoneAmount(project: Project, stage: ConstructionStageId) {
  return Math.round(contractBase(project) * constructionStage(stage).percent / 100)
}

export function approvedVariations(project: Project) {
  return project.changes.filter(change => change.decision?.status === 'Approved').reduce((total, change) => total + change.costImpact, 0)
}

export function pendingChanges(project: Project) {
  return project.changes.filter(change => !change.decision)
}

/**
 * Stage 6C and 12A. The contract value is the final quotation plus approved variations. 20% came in
 * before the handover (Architecture), 75% comes in milestones and the last 5% with the variations at
 * the final settlement.
 */
export function moneySummary(project: Project) {
  const base = contractBase(project)
  const variations = approvedVariations(project)
  const contractValue = base + variations
  const initial = project.handover.initialPayment.received ?? 0
  const milestones = CONSTRUCTION_STAGES.map(stage => ({ stage, amount: milestoneAmount(project, stage.id), ...project.construction.stages[stage.id]?.milestone }))
  const milestonesReceived = milestones.reduce((total, item) => total + (item.received?.amount ?? 0), 0)
  const milestonesRecommendedUnpaid = milestones.filter(item => item.recommended && !item.received)
  const settlement = project.settlements.reduce((total, payment) => total + (payment.amount ?? 0), 0)
  const received = initial + milestonesReceived + settlement
  const finalSettlementDue = Math.round(base * FINAL_SETTLEMENT_PERCENT / 100) + variations
  return {
    base, variations, contractValue, initial, milestones, milestonesReceived, milestonesRecommendedUnpaid, settlement, received,
    finalSettlementDue, balance: Math.max(0, contractValue - received),
    pendingAmount: milestonesRecommendedUnpaid.reduce((total, item) => total + (item.recommended?.amount ?? 0), 0),
  }
}

// --- Status: the CRM status and the parallel status fields --------------------------------------

/**
 * The project's CRM status (one of the 32 in the document's table) and its process owner. Construction,
 * quality, payment, customer approvals and escalations are also tracked as parallel fields (statusFields).
 */
export function crmStatus(project: Project): { status: CrmStatus; owner: string } {
  const status = statusOf(project)
  return { status, owner: statusOwner(status) }
}

function statusOf(project: Project): CrmStatus {
  if (project.closed) return 'Project Closed'
  if (project.warranty) return 'Warranty Support Active'
  if (isStepDone(project, 's13')) return 'Project Handed Over'
  if (isCheckpointDone(project, 'cp4')) return 'Ready for Handover'
  if (isStepDone(project, 's11')) {
    const settling = !isStepDone(project, 's12a') && (!!project.steps.s12a?.savedAt || project.settlements.length > 0)
    return settling ? 'Final Settlement In Progress' : 'Customer Acceptance Received'
  }
  if (isCheckpointDone(project, 'cp3')) return project.steps.s11?.savedAt ? 'Customer Walkthrough Pending' : 'Final Quality Clearance Received'
  if (isStepDone(project, 's10')) return 'Final Inspection In Progress'
  if (isStepDone(project, 's9')) return 'Snag Rectification In Progress'
  if (isConstructionDone(project)) return project.steps.s9?.savedAt ? 'Final Inspection In Progress' : 'Construction Completed'
  if (isCheckpointDone(project, 'cp1')) {
    if (!project.construction.startedAt) return 'Ready for Construction'
    const stage = currentConstructionStage(project)!
    const state = constructionStageState(project, stage.id)
    if (state === 'Rectification pending') return 'Quality Rectification Pending'
    if (state === 'Inspection pending') return 'Quality Inspection Pending'
    if (state === 'Payment with Finance') return 'Milestone Payment Pending'
    if (state === 'In progress') return stage.status as CrmStatus
    // Not started: the stage before it is through the cycle.
    const index = CONSTRUCTION_STAGES.indexOf(stage)
    if (index === 0) return 'Construction Started'
    const previous = project.construction.stages[CONSTRUCTION_STAGES[index - 1].id]
    return previous?.milestone.received ? 'Quality Inspection Cleared' : 'Milestone Payment Pending'
  }
  if (isStepDone(project, 's4')) return 'Site Readiness In Progress'
  if (isStepDone(project, 's3a') && isStepDone(project, 's3b')) return 'Site Readiness In Progress'
  if (isStepDone(project, 's3a')) return 'Construction Schedule Approved'
  if (isStepDone(project, 's2')) return 'Kickoff Meeting Completed'
  if (project.allocation) return 'Project Manager Assigned'
  if (isStepDone(project, 's1') || project.steps.s1?.savedAt) return 'Documentation Verification In Progress'
  return 'Project Handover Received'
}

export type Tone = 'teal' | 'blue' | 'amber' | 'violet' | 'green' | 'orange' | 'slate' | 'red'

export interface StatusField { label: string; value: string; tone: Tone }

/** Construction progress, quality inspection, payment status, customer approvals and escalations, side by side. */
export function statusFields(project: Project): StatusField[] {
  const cleared = CONSTRUCTION_STAGES.filter(stage => project.construction.stages[stage.id]?.cleared).length
  const current = currentConstructionStage(project)
  const construction: StatusField = isConstructionDone(project)
    ? { label: 'Construction', value: 'Completed · 9 of 9 stages', tone: 'green' }
    : !project.construction.startedAt ? { label: 'Construction', value: isCheckpointDone(project, 'cp1') ? 'Ready to start' : 'Not started', tone: 'slate' }
    : { label: 'Construction', value: `${current!.title} · ${cleared} of 9 cleared`, tone: 'teal' }

  const ncr = project.ncrs.find(item => !item.closed)
  const waiting = CONSTRUCTION_STAGES.find(stage => constructionStageState(project, stage.id) === 'Inspection pending')
  const openSnags = project.snags.filter(snag => snag.status !== 'Closed')
  const quality: StatusField = ncr ? { label: 'Quality', value: `${ncr.rectified ? 'Reinspection pending' : 'Rectification pending'} · ${ncr.id}`, tone: 'red' }
    : waiting ? { label: 'Quality', value: `Inspection pending · ${constructionStage(waiting.id).title}`, tone: 'amber' }
    : openSnags.length ? { label: 'Quality', value: `${openSnags.length} open snag${openSnags.length > 1 ? 's' : ''}`, tone: 'orange' }
    : isCheckpointDone(project, 'cp3') ? { label: 'Quality', value: 'Final clearance received', tone: 'green' }
    : cleared ? { label: 'Quality', value: `Cleared up to ${CONSTRUCTION_STAGES.filter(stage => project.construction.stages[stage.id]?.cleared).at(-1)!.title}`, tone: 'green' }
    : { label: 'Quality', value: 'No inspection yet', tone: 'slate' }

  // Percentages and Finance's confirmation only: amounts are Finance's (CRM corrections 2, item 18).
  const withFinance = paymentsWithFinance(project)
  const payment: StatusField = withFinance.length ? { label: 'Payment', value: `With Finance · ${withFinance.map(stage => `${stage.title} ${stage.percent}%`).join(', ')}`, tone: 'amber' }
    : project.noc ? { label: 'Payment', value: `No dues · NOC ${project.noc.number}`, tone: 'green' }
    : isStepDone(project, 's12a') ? { label: 'Payment', value: 'Fully settled · NOC with Finance', tone: 'green' }
    : isStepDone(project, 's11') ? { label: 'Payment', value: 'Final settlement (5%) with Finance', tone: 'amber' }
    : { label: 'Payment', value: `Up to date · ${paidPercent(project)}% paid`, tone: 'green' }

  const awaitingCustomer = project.changes.filter(change => !change.decision && !change.customerApproval).length
  const awaitingHead = project.changes.filter(change => !change.decision && change.customerApproval).length
  const approvals: StatusField = awaitingCustomer ? { label: 'Customer approvals', value: `${awaitingCustomer} change${awaitingCustomer > 1 ? 's' : ''} awaiting the customer`, tone: 'violet' }
    : awaitingHead ? { label: 'Customer approvals', value: `${awaitingHead} change${awaitingHead > 1 ? 's' : ''} awaiting the Head`, tone: 'violet' }
    : { label: 'Customer approvals', value: 'None pending', tone: 'slate' }

  const openEscalations = project.escalations.filter(item => !item.resolved).length
  const escalations: StatusField = openEscalations ? { label: 'Escalations', value: `${openEscalations} open`, tone: 'red' } : { label: 'Escalations', value: 'None open', tone: 'slate' }
  return [construction, quality, payment, approvals, escalations]
}

/** Short stage name for badges. */
export function stageLabel(project: Project) {
  const phase = currentPhase(project)
  if (!phase) return 'Closed'
  if (phase.id === 'construction') {
    const stage = currentConstructionStage(project)
    return project.construction.startedAt && stage ? `Construction · ${stage.title}` : 'Construction · to start'
  }
  if (phase.id === 'p14') return project.warranty ? 'Stage 14 · warranty' : 'Stage 14 · to start'
  if (phase.id === 'p2') return project.allocation ? 'Stage 2 · kickoff' : 'Stage 2 · allocation'
  if (phase.checkpoint) return `${phase.label} · ${project.checkpoints[phase.checkpoint]?.requested ? 'awaiting sign-off' : 'to request'}`
  if (phase.steps.length > 1) {
    const done = phase.steps.filter(step => isStepDone(project, step)).map(step => stepById(step).code)
    return done.length ? `${phase.label} · ${done.join(', ')} done` : phase.label
  }
  return phase.label
}

// --- Planned vs actual ---------------------------------------------------------------------------

/** Planned vs Actual Progress Tracker: the baseline (stage 3A) against the actual start and clearance. */
export function plannedVsActual(project: Project, at: string = today()) {
  const plan = project.steps.s3a?.data ?? {}
  return CONSTRUCTION_STAGES.map(stage => {
    const record = project.construction.stages[stage.id]
    const plannedStart = plan[`${stage.id}Start`] ?? ''
    const plannedFinish = plan[`${stage.id}Finish`] ?? ''
    const actualStart = record?.startedAt?.slice(0, 10) ?? ''
    const actualFinish = record?.cleared?.at.slice(0, 10) ?? ''
    const late = (actual: string, planned: string) => (planned && actual ? Math.round((timeOf(actual) - timeOf(planned)) / 86_400_000) : null)
    let delay: number | null = late(actualFinish, plannedFinish)
    if (delay === null && plannedFinish && !actualFinish && at > plannedFinish) delay = Math.round((timeOf(at) - timeOf(plannedFinish)) / 86_400_000)
    if (delay === null && plannedStart && !actualStart && at > plannedStart) delay = Math.round((timeOf(at) - timeOf(plannedStart)) / 86_400_000)
    const state = !plannedStart ? 'Not planned' : delay === null ? 'On track' : delay > 0 ? `${delay} days late` : delay < 0 ? `${-delay} days early` : 'On time'
    return { stage, plannedStart, plannedFinish, actualStart, actualFinish, delay, state }
  })
}

// --- Visibility and permissions ------------------------------------------------------------------

/** Project managers see the projects allocated to them; the Quality Engineer and the Head see every project. */
export function visibleProjects(state: ProjectManagementState, user: User) {
  return user.role === 'project_manager' ? state.projects.filter(project => project.projectManagerId === user.id) : state.projects
}

/** The project manager's own work (the Head can do it too). */
export function canManageProject(user: User, project: Project) {
  return user.role === 'head' || (user.role === 'project_manager' && project.projectManagerId === user.id)
}

export function canDoStep(user: User, project: Project, step: StepId) {
  const doer = stepById(step).doer
  if (doer === 'quality') return user.role === 'quality_engineer'
  if (doer === 'finance') return false
  if (doer === 'pm-or-quality') return user.role === 'quality_engineer' || canManageProject(user, project)
  return canManageProject(user, project)
}

export const isQuality = (user: User) => user.role === 'quality_engineer'

/** Construction-time registers (reports, materials, tests, safety) are open from stage 4 until the handover. */
export function registersOpen(project: Project) {
  return hasReached(project, 'p4') && !isStepDone(project, 's13') && !project.closed
}

/** Change requests can be raised until the customer accepts the house. */
export function changesOpen(project: Project) {
  return !isStepDone(project, 's11') && !project.closed
}

export function isReadOnly(project: Project) {
  return !!project.closed
}

// --- Warranty -------------------------------------------------------------------------------------

export function warrantyEnds(handedOverOn: string) {
  return addMonths(handedOverOn, DEFECT_LIABILITY_MONTHS)
}

export function closeMissing(project: Project, at: string = today()) {
  const missing: string[] = []
  if (!project.warranty) missing.push('Start warranty support (Warranty & Defect Liability Register)')
  else if (at < project.warranty.endsOn) missing.push(`The defect liability period ends on ${project.warranty.endsOn}`)
  const open = project.serviceRequests.filter(request => request.status !== 'Closed')
  if (open.length) missing.push(`Close the open service requests (${open.map(request => request.id).join(', ')})`)
  return missing
}

export function isOverdue(date: string | undefined, at: string = today()) {
  return !!date && date.slice(0, 10) < at
}

// --- Mandatory documentation ---------------------------------------------------------------------

export interface DocumentEntry {
  number: number
  name: typeof MANDATORY_DOCUMENTS[number]
  /** Where in the flow it is produced. */
  stage: string
  /** Filed (a one-off document is in), Kept (a register with entries), or Not yet. */
  status: 'Filed' | 'Kept' | 'Not yet'
  detail: string
}

/** The 35 mandatory project management documents and where each one stands for this project. */
export function documentRegister(project: Project): DocumentEntry[] {
  const file = (step: StepId, key: string) => (isStepDone(project, step) ? project.steps[step]?.data[key] ?? '' : '')
  const inspections = Object.values(project.construction.stages).flatMap(stage => stage?.inspections ?? [])
  const cleared = CONSTRUCTION_STAGES.filter(stage => project.construction.stages[stage.id]?.cleared).length
  const recommended = CONSTRUCTION_STAGES.filter(stage => project.construction.stages[stage.id]?.milestone.recommended).length
  const reports = (type: string) => project.reports.filter(report => report.type === type).length
  const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
  const once = (value: string, stage: string): Pick<DocumentEntry, 'stage' | 'status' | 'detail'> => ({ stage, status: value ? 'Filed' : 'Not yet', detail: value || '—' })
  const register = (n: number, stage: string, label: string, many?: string): Pick<DocumentEntry, 'stage' | 'status' | 'detail'> => ({ stage, status: n ? 'Kept' : 'Not yet', detail: n ? count(n, label, many) : '—' })
  const entries: Pick<DocumentEntry, 'stage' | 'status' | 'detail'>[] = [
    once(file('s1', 'checklistFile'), 'Stage 1'),
    once(file('s2', 'minutes'), 'Stage 2'),
    once(file('s3a', 'plan'), 'Stage 3A'),
    once(file('s3a', 'scheduleFile'), 'Stage 3A'),
    once(isStepDone(project, 's4') ? `${READINESS_CHECKLIST.length} checks done` : '', 'Stage 4'),
    once(file('s3b', 'itp'), 'Stage 3B'),
    register(project.materials.filter(item => item.decision).length, 'Stage 6B', 'decision'),
    register(reports('DPR'), 'Stage 6A', 'report'),
    register(reports('WPR'), 'Stage 6A', 'report'),
    register(reports('MPR'), 'Stage 6A', 'report'),
    once(file('s4', 'report'), 'Stage 4'),
    register(inspections.length, 'Stage 6B', 'request'),
    register(project.materials.length, 'Stage 6B', 'request'),
    register(inspections.filter(item => item.result).length, 'Checkpoint 2', 'inspection'),
    register(project.tests.length, 'Stage 6B', 'test report'),
    register(project.ncrs.length, 'Stage 6B', 'NCR'),
    register(project.ncrs.filter(ncr => ncr.rectified).length, 'Stage 6B', 'corrective action'),
    register(project.safety.length, 'Stage 6B', 'observation'),
    once(isStepDone(project, 's3a') ? 'Baseline against actual dates' : '', 'Stage 6A'),
    register(cleared, 'Checkpoint 2', 'stage verified', 'stages verified'),
    register(recommended, 'Stage 7', 'recommendation'),
    register(project.changes.filter(change => change.type === 'Design change request').length, 'Stage 8', 'request'),
    register(project.changes.filter(change => change.type === 'Additional work / variation order').length, 'Stage 8', 'variation order'),
    register(project.risks.length, 'Stage 3A · 8', 'risk'),
    register(project.communications.length, 'Stage 6D', 'entry', 'entries'),
    register(project.escalations.length, 'Stage 8', 'escalation'),
    once(isStepDone(project, 's9') ? `${FINAL_INSPECTION.length} points inspected` : '', 'Stage 9'),
    register(project.snags.length, 'Stage 10', 'snag'),
    once(file('s11', 'acceptanceForm'), 'Stage 11'),
    once(file('s12a', 'statement'), 'Stage 12A'),
    once(file('s12b', 'handoverChecklist'), 'Stage 12B'),
    once(file('s13', 'certificate'), 'Stage 13'),
    once(file('s13', 'rating'), 'Stage 13'),
    once(project.warranty?.register ?? '', 'Stage 14'),
    register(project.serviceRequests.length, 'Stage 14', 'request'),
  ]
  return MANDATORY_DOCUMENTS.map((name, index) => ({ number: index + 1, name, ...entries[index] }))
}
