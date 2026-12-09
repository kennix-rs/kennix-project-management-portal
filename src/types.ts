/**
 * Quality & Project Management domain ("Quality & Project Management CRM Page", 2026-12-01). A project
 * arrives once the Architecture team finishes its stage 14 (the joint handover meeting with the
 * architect, the contractor and the project manager) and follows the "KENNIX – Project Management
 * Master Process Flow": 14 stages with 4 approval checkpoints, from the handover to the warranty.
 * Stages 5 to 8 repeat for every construction stage (foundation to painting & finishing).
 */

export type Role = 'project_manager' | 'quality_engineer' | 'head'

export interface User {
  id: string
  name: string
  email: string
  role: Role
  title: string
  initials: string
  managerId?: string
}

export type PackageType = 'Basic' | 'Standard' | 'Luxury' | 'Ultra Luxury'

export interface Customer {
  name: string
  mobile: string
  email: string
  location: string
  city: string
  state: string
  pincode: string
}

export interface Activity {
  id: string
  type: string
  description: string
  actor: string
  createdAt: string
}

export interface Comment {
  id: string
  text: string
  author: string
  createdAt: string
}

/** What the Architecture team hands over at its stage 14 (DOMAIN.md §6 and §12). */
export interface ArchitectureHandover {
  architect: string
  /** The joint handover meeting with the architect, the contractor and the project manager. */
  meetingAt: string
  handedOverAt: string
  /** The project manager named at the joint meeting; the Head confirms or changes it at stage 2. */
  projectManager: string
  contractor: string
  salesOwner: string
  packageType: PackageType
  propertyType: string
  plotSize: string
  builtUpArea: string
  floors: string
  /** The amount is Finance's: the API never sends it to the team (CRM corrections 2, item 18); the preview keeps it for the backend's demo. */
  finalQuotation: { number: string; amount?: number; fileName: string }
  agreement: { number: string; fileName: string; signedOn: string }
  approvals: { authority: string; permit: string; approvedOn: string; gfcFileName: string }
  boqFileName: string
  /** Frozen plan, structural, MEP and coordinated drawings. */
  drawings: string
  /** 20% of the final quotation, confirmed by Finance before the handover (the token counts towards it). The API sends only `paid`. */
  initialPayment: { paid?: boolean; due?: number; received?: number; token?: number }
  notes: string
}

/** One stage's answers. Values are text (file fields hold file names); the rules check them. */
export interface StepRecord {
  data: Record<string, string>
  savedAt?: string
  completedAt?: string
  completedBy?: string
}

/** Stage-level steps with their own form. Stages 5–8 are the construction cycle (see ConstructionStageRecord). */
export type StepId = 's1' | 's2' | 's3a' | 's3b' | 's4' | 's9' | 's10' | 's11' | 's12a' | 's12b' | 's13' | 's14'
/** Checkpoint 2 happens once per construction stage, as its quality clearance. */
export type CheckpointId = 'cp1' | 'cp2' | 'cp3' | 'cp4'
export type SignedCheckpointId = 'cp1' | 'cp3' | 'cp4'
export type PhaseId = 'p1' | 'p2' | 'p3' | 'p4' | 'cp1' | 'construction' | 'p9' | 'p10' | 'cp3' | 'p11' | 'p12' | 'cp4' | 'p13' | 'p14'

export type ConstructionStageId = 'foundation' | 'plinth' | 'structure' | 'masonry' | 'mep' | 'waterproofing' | 'plastering' | 'flooring' | 'finishing'

/**
 * Checkpoints 1, 3 and 4. The project manager asks for sign-off; the Head of Project Management
 * (1 and 4) or the Quality Engineer (3) signs off or sends it back with a reason.
 */
export interface CheckpointRecord {
  requested?: { at: string; by: string; note: string }
  signedOff?: { at: string; by: string; note: string }
  returns: { at: string; by: string; reason: string }[]
}

export type Answer = 'Yes' | 'No' | 'N/A'

/** A Work Inspection Request (WIR) and its result. A failed one raises a Non-Conformance Report. */
export interface Inspection {
  id: string
  requestedAt: string
  requestedBy: string
  /** Level 1: the contractor's own quality check before asking KENNIX to inspect. */
  internalQc: { by: string; notes: string }
  workCompletedOn: string
  photos: string
  /** Set when this request follows a rectified NCR. */
  reinspectionOf?: string
  result?: {
    at: string
    by: string
    answers: Record<string, { answer: Answer; comment: string }>
    /** Level 3: a qualified technical consultant or third-party auditor, where one took part. */
    consultant: string
    testReports: string
    outcome: 'Cleared' | 'Non-conformance'
  }
}

export interface NonConformance {
  id: string
  stage: ConstructionStageId
  inspectionId: string
  raisedAt: string
  raisedBy: string
  /** The checklist items that failed. */
  items: string[]
  correctiveAction: string
  dueOn: string
  rectified?: { at: string; by: string; notes: string; photos: string }
  closed?: { at: string; by: string }
}

/** Stage 7: the payment requested when the stage is cleared, and Finance's confirmation (amounts are Finance's). */
export interface Milestone {
  recommended?: { at: string; by: string; amount?: number; note: string; reference: string }
  received?: { at: string; reference: string; recordedBy: string; amount?: number }
}

/** Stages 5–8 for one construction stage: execution, inspection (checkpoint 2), payment. */
/** One of the contractor's works for a stage, recorded as done by the project manager. */
export interface WorkDone {
  doneOn: string
  by: string
  at: string
}

export interface ConstructionStageRecord {
  startedAt?: string
  startedBy?: string
  /** The contractor's works done (keys W1, W2, … from STAGE_WORKS), recorded by the project manager. */
  works?: Record<string, WorkDone>
  inspections: Inspection[]
  /** Checkpoint 2: stage-wise quality & milestone verification, signed by the Quality Engineer. */
  cleared?: { at: string; by: string }
  milestone: Milestone
}

export type ReportType = 'DPR' | 'WPR' | 'MPR'

export interface ProgressReport {
  id: string
  type: ReportType
  date: string
  stage: ConstructionStageId | ''
  workDone: string
  manpower: number
  issues: string
  photos: string
  sharedWithCustomer: boolean
  by: string
  createdAt: string
}

export interface MaterialInspection {
  id: string
  material: string
  specification: string
  quantity: string
  supplier: string
  deliveredOn: string
  raisedBy: string
  raisedAt: string
  decision?: { status: 'Approved' | 'Rejected'; at: string; by: string; note: string; testReport: string }
}

export interface QualityTest {
  id: string
  test: string
  stage: ConstructionStageId | ''
  sampledOn: string
  lab: string
  result: 'Pass' | 'Fail'
  report: string
  notes: string
  by: string
  createdAt: string
}

export type Priority = 'Low' | 'Medium' | 'High'

export interface SafetyObservation {
  id: string
  observation: string
  severity: Priority
  raisedOn: string
  raisedBy: string
  closed?: { at: string; by: string; action: string }
}

export type CommunicationMode = 'Call' | 'WhatsApp' | 'Email' | 'Site visit' | 'Meeting'

export interface CommunicationEntry {
  id: string
  at: string
  mode: CommunicationMode
  summary: string
  by: string
}

export type ChangeType = 'Design change request' | 'Additional work / variation order'

export interface ChangeRequest {
  id: string
  type: ChangeType
  raisedOn: string
  raisedBy: string
  requestedBy: 'Customer' | 'Architect' | 'Contractor' | 'KENNIX'
  description: string
  reason: string
  costImpact: number
  timeImpactDays: number
  customerApproval?: { at: string; mode: CommunicationMode; recordedBy: string }
  decision?: { status: 'Approved' | 'Rejected'; at: string; by: string; note: string }
}

export interface Escalation {
  id: string
  raisedOn: string
  raisedBy: string
  issue: string
  priority: Priority
  recordedBy: string
  resolved?: { at: string; by: string; resolution: string }
}

export interface Risk {
  id: string
  risk: string
  impact: Priority
  likelihood: Priority
  mitigation: string
  owner: string
  status: 'Open' | 'Closed'
  createdAt: string
}

export type SnagStatus = 'Open' | 'In progress' | 'Closed'
export type SnagSource = 'Final inspection' | 'Customer walkthrough'

/** Stage 10 (and the walkthrough): an owner, a target date, before-and-after photos, reinspection evidence. */
export interface Snag {
  id: string
  issue: string
  location: string
  priority: Priority
  owner: string
  targetDate: string
  beforePhoto: string
  source: SnagSource
  /** The final quality inspection item it came from, when it did. */
  checklistItem: string
  status: SnagStatus
  raisedBy: string
  raisedAt: string
  rectified?: { at: string; by: string; afterPhoto: string; notes: string }
  reinspection?: { at: string; by: string; evidence: string; note: string }
  reopened: { at: string; by: string; note: string }[]
}

export type ServiceCategory = 'Civil' | 'Plumbing' | 'Electrical' | 'Waterproofing' | 'Finishing' | 'Other'

export interface ServiceRequest {
  id: string
  reportedOn: string
  issue: string
  location: string
  category: ServiceCategory
  priority: Priority
  /** Reported within the defect liability period: the contractor rectifies it at its own cost. */
  underLiability: boolean
  recordedBy: string
  status: 'Open' | 'In progress' | 'Closed'
  resolution?: { at: string; by: string; notes: string }
}

export interface Payment {
  id: string
  amount: number
  reference: string
  paidAt: string
  recordedBy: string
}

export interface Project {
  journeyId: string
  /** KX-PR-<year>-<number>: the reference the customer sees in the Client Portal. */
  reference: string
  receivedAt: string
  customer: Customer
  handover: ArchitectureHandover
  projectManagerId: string
  /** Stage 2: the Head of Project Management allocates (confirms or changes) the project manager. */
  allocation?: { at: string; by: string; note: string }
  steps: Partial<Record<StepId, StepRecord>>
  checkpoints: Partial<Record<SignedCheckpointId, CheckpointRecord>>
  construction: { startedAt?: string; startedBy?: string; stages: Partial<Record<ConstructionStageId, ConstructionStageRecord>> }
  ncrs: NonConformance[]
  reports: ProgressReport[]
  materials: MaterialInspection[]
  tests: QualityTest[]
  safety: SafetyObservation[]
  communications: CommunicationEntry[]
  changes: ChangeRequest[]
  escalations: Escalation[]
  risks: Risk[]
  snags: Snag[]
  /** Stage 12A: the final settlement towards the balance (variations and the last 5%), recorded by Finance. */
  settlements: Payment[]
  /** The project completion and release certificate (no dues), signed by the Finance Manager; checkpoint 4 waits for it. */
  noc?: { number: string; signedBy: string; signedAt: string; remarks: string }
  /** Stage 14: the Warranty & Defect Liability Register. */
  warranty?: { startsOn: string; endsOn: string; contact: string; register: string; by: string; at: string }
  serviceRequests: ServiceRequest[]
  closed?: { at: string; by: string; notes: string }
  comments: Comment[]
  activities: Activity[]
}

/** A project still with Architecture at its stage 14: it arrives here after the joint handover meeting. */
export interface IncomingProject {
  journeyId: string
  reference: string
  customer: Customer
  architect: string
  contractor: string
  packageType: PackageType
  finalQuotationNumber: string
  readySince: string
  note: string
}

export interface ProjectManagementState {
  projects: Project[]
  incoming: IncomingProject[]
}
