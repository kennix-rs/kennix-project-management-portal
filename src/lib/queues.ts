/** Work waiting for someone: the Quality Engineer's queue and the approvals. */
import { CONSTRUCTION_STAGES, constructionStage } from './checklists'
import { awaitingSignOff, canSignOff, currentPhase, isStepDone, isStepOpen } from './rules'
import type { ConstructionStageId, Project, SignedCheckpointId, User } from '../types'

export interface QualityItem {
  project: Project
  kind: 'Inspection request' | 'Material inspection' | 'Snag reinspection' | 'Final inspection' | 'Quality plan (ITP)' | 'Checkpoint 3'
  title: string
  detail: string
  since: string
  stage?: ConstructionStageId
  tab: string
}

/** What the Quality Engineer has to do: inspections, material decisions, snag reinspections, stage 9, stage 3B, checkpoint 3. */
export function qualityQueue(projects: Project[]): QualityItem[] {
  const items: QualityItem[] = []
  for (const project of projects) {
    if (project.closed) continue
    for (const stage of CONSTRUCTION_STAGES) {
      const pending = project.construction.stages[stage.id]?.inspections.find(item => !item.result)
      if (pending) items.push({ project, kind: 'Inspection request', title: `${pending.id} · ${stage.title}`, detail: pending.reinspectionOf ? `Reinspection after ${pending.reinspectionOf}` : `Work completed ${pending.workCompletedOn}`, since: pending.requestedAt, stage: stage.id, tab: 'construction' })
    }
    for (const material of project.materials.filter(item => !item.decision)) items.push({ project, kind: 'Material inspection', title: `${material.id} · ${material.material}`, detail: `${material.specification}, ${material.quantity}`, since: material.raisedAt, tab: 'quality' })
    for (const snag of project.snags.filter(item => item.status !== 'Closed' && item.rectified)) items.push({ project, kind: 'Snag reinspection', title: `${snag.id} · ${snag.issue}`, detail: `${snag.location} · rectified ${snag.rectified!.at.slice(0, 10)}`, since: snag.rectified!.at, tab: 'quality' })
    if (isStepOpen(project, 's9')) items.push({ project, kind: 'Final inspection', title: 'Stage 9 · Final Quality Inspection Checklist', detail: 'Construction completed: 31 points and hold point 11', since: project.construction.stages.finishing?.milestone.recommended?.at ?? project.receivedAt, tab: 'stages' })
    if (isStepOpen(project, 's3b')) items.push({ project, kind: 'Quality plan (ITP)', title: 'Stage 3B · Quality Inspection & Monitoring Plan', detail: 'Inspection and Test Plan with the 11 hold points', since: project.steps.s2?.completedAt ?? project.receivedAt, tab: 'stages' })
    if (awaitingSignOff(project) === 'cp3') items.push({ project, kind: 'Checkpoint 3', title: 'Final Quality & Completion Clearance', detail: project.checkpoints.cp3!.requested!.note || 'Sign-off requested', since: project.checkpoints.cp3!.requested!.at, tab: 'stages' })
  }
  return items.sort((a, b) => a.since.localeCompare(b.since))
}

export interface ApprovalItem {
  project: Project
  kind: 'Checkpoint' | 'Allocation' | 'Change'
  title: string
  detail: string
  since: string
  checkpoint?: SignedCheckpointId
  /** Can this user act on it? */
  yours: boolean
  tab: string
}

/** Checkpoint sign-offs, project manager allocations and change decisions. */
export function approvals(user: User, projects: Project[]): ApprovalItem[] {
  const items: ApprovalItem[] = []
  for (const project of projects) {
    if (project.closed) continue
    const checkpoint = awaitingSignOff(project)
    if (checkpoint) {
      const phase = currentPhase(project)!
      items.push({ project, kind: 'Checkpoint', title: `${phase.label}: ${phase.title}`, detail: project.checkpoints[checkpoint]!.requested!.note || 'Ready for sign-off', since: project.checkpoints[checkpoint]!.requested!.at, checkpoint, yours: canSignOff(user, project, checkpoint), tab: 'stages' })
    }
    if (currentPhase(project)?.id === 'p2' && !project.allocation) items.push({ project, kind: 'Allocation', title: 'Stage 2: allocate the project manager', detail: `Named at the Architecture handover: ${project.handover.projectManager}`, since: project.steps.s1?.completedAt ?? project.receivedAt, yours: user.role === 'head', tab: 'stages' })
    for (const change of project.changes.filter(item => !item.decision)) {
      items.push({ project, kind: 'Change', title: `${change.id} · ${change.type}`, detail: change.customerApproval ? `Customer approved ${change.customerApproval.at.slice(0, 10)} · ${change.description}` : `Waiting for the customer · ${change.description}`, since: change.raisedOn, yours: user.role === 'head' && !!change.customerApproval, tab: 'changes' })
    }
  }
  return items.sort((a, b) => a.since.localeCompare(b.since))
}

export const stageTitle = (stage: ConstructionStageId) => constructionStage(stage).title
export { isStepDone }
