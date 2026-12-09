/**
 * LocalProjectManagementService keeps the Quality & Project Management preview's data in localStorage
 * and enforces its rules. Screens only talk to this class, so an API-backed version can replace it
 * later (as ApiCrmService did for Telesales).
 */
import { CONSTRUCTION_STAGES, constructionStage, stageChecklist, stageWorks } from '../lib/checklists'
import {
  canDoStep, canManageProject, canSignOff, changesOpen, CHECKPOINTS, checkpointMissing, closeMissing, currentPhase, finalInspectionNoItems, hasReached,
  inspectionMissing, isCheckpointDone, isQuality, isStepDone, isStepOpen, milestoneAmount, moneySummary, openNcr, PHASES, registersOpen, signerLabel,
  stageStartMissing, stepBlocker, stepById, stepMissing, waitingFor, warrantyEnds, worksLocked, worksMissing,
} from '../lib/rules'
import { createInitialState, PASSWORD, previewUsers } from '../data/fixtures'
import { formatINR, isValidDate, makeId, nextNumber, now, timeOf, today } from '../lib/utils'
import type {
  ChangeRequest, CommunicationMode, ConstructionStageId, Escalation, Inspection, MaterialInspection, Priority, ProgressReport, Project,
  ProjectManagementState, QualityTest, Risk, ServiceRequest, SignedCheckpointId, Snag, StepId, User,
} from '../types'

import {
  ApiProjectManagementService, type ChangeInput, type InspectionRequestInput, type InspectionResultInput, type MaterialInput, type ReportInput,
  type RiskInput, type ServiceRequestInput, type SnagInput, type TestInput,
} from './apiProjectService'
import { ProjectError } from './errors'

export const STORAGE_KEY = 'kennix.project-management.state.v1'

export { ProjectError }
export type {
  ChangeInput, InspectionRequestInput, InspectionResultInput, MaterialInput, ReportInput, RiskInput, ServiceRequestInput, SnagInput, TestInput,
}

const notFuture = (value: string, label: string, at = today()) => {
  if (!isValidDate(value)) throw new ProjectError(`Choose the ${label}`)
  const day = value.length === 10 ? value : today(new Date(value))
  if (day > at) throw new ProjectError(`The ${label} can’t be in the future`)
}
const atLeast = (text: string, length: number, message: string) => {
  if (text.trim().length < length) throw new ProjectError(message)
}

export class LocalProjectManagementService {
  private read(): ProjectManagementState {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) return JSON.parse(saved) as ProjectManagementState
    } catch {
      // Unreadable saved data: start again from the demo data.
    }
    const state = createInitialState()
    this.write(state)
    return state
  }

  private write(state: ProjectManagementState) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }

  /** Loads, applies one change and saves, so every action is all-or-nothing. */
  private change<T>(work: (state: ProjectManagementState) => T): T {
    const state = this.read()
    const result = work(state)
    this.write(state)
    return result
  }

  /** The project, if the user may see it; closed projects are read-only. */
  private project(state: ProjectManagementState, journeyId: string, actor: User, { editable = true } = {}) {
    const project = state.projects.find(item => item.journeyId === journeyId)
    if (!project || (actor.role === 'project_manager' && project.projectManagerId !== actor.id)) throw new ProjectError('Project not found')
    if (editable && project.closed) throw new ProjectError('This project is closed and read-only')
    return project
  }

  /** The project manager's own work, or the Head's. */
  private managed(state: ProjectManagementState, journeyId: string, actor: User) {
    const project = this.project(state, journeyId, actor)
    if (!canManageProject(actor, project)) throw new ProjectError(actor.role === 'quality_engineer' ? 'The project manager records this, not the Quality team' : 'Only the project’s project manager or the Head of Project Management can do this')
    return project
  }

  private quality(state: ProjectManagementState, journeyId: string, actor: User) {
    const project = this.project(state, journeyId, actor)
    if (!isQuality(actor)) throw new ProjectError('Only the Quality Engineer can do this')
    return project
  }

  private log(project: Project, actor: User, type: string, description: string) {
    project.activities.unshift({ id: makeId('ACT'), type, description, actor: actor.name, createdAt: now().toISOString() })
  }

  private openStep(project: Project, step: StepId) {
    if (isStepDone(project, step)) throw new ProjectError(`Stage ${stepById(step).code} is done and frozen`)
    const first = waitingFor(project, step)
    if (first) throw new ProjectError(`Stage ${stepById(step).code} opens after stage ${first.code} (${first.title}) is done`)
    if (!isStepOpen(project, step)) {
      const phase = currentPhase(project)
      throw new ProjectError(`Stage ${stepById(step).code} opens after ${phase?.label ?? 'the earlier stages'}`)
    }
  }

  private inConstruction(project: Project) {
    if (currentPhase(project)?.id !== 'construction') throw new ProjectError('This is part of the construction cycle (stages 5–8), which is not open for this project')
  }

  private stageRecord(project: Project, stage: ConstructionStageId) {
    project.construction.stages[stage] ??= { inspections: [], milestone: {} }
    return project.construction.stages[stage]!
  }

  // --- Session ------------------------------------------------------------------------------

  async getState(): Promise<ProjectManagementState> { return structuredClone(this.read()) }
  async listUsers(): Promise<User[]> { return structuredClone(previewUsers) }

  async login(email: string, password: string): Promise<User | null> {
    const user = previewUsers.find(item => item.email === email.trim().toLowerCase())
    return user && password === PASSWORD ? structuredClone(user) : null
  }

  async logout() {}

  reset() { localStorage.removeItem(STORAGE_KEY) }

  // --- Stages ---------------------------------------------------------------------------------

  private stepActor(project: Project, step: StepId, actor: User) {
    if (canDoStep(actor, project, step)) return
    const doer = stepById(step).doer
    if (doer === 'finance') throw new ProjectError('Finance completes the final financial reconciliation (stage 12A) in the Finance portal')
    throw new ProjectError(doer === 'quality' ? `Stage ${stepById(step).code} is recorded by the Quality Engineer` : `Stage ${stepById(step).code} is recorded by the project’s project manager or the Head of Project Management`)
  }

  /** Saves a stage's answers without marking it done. */
  async saveStep(journeyId: string, step: StepId, data: Record<string, string>, actor: User) {
    this.change(state => {
      const project = this.project(state, journeyId, actor)
      this.stepActor(project, step, actor)
      this.openStep(project, step)
      project.steps[step] = { ...project.steps[step], data: clean(data), savedAt: now().toISOString() }
    })
  }

  /** Marks a stage done once everything it needs is there; it's frozen from then on. */
  async completeStep(journeyId: string, step: StepId, data: Record<string, string>, actor: User) {
    this.change(state => {
      const project = this.project(state, journeyId, actor)
      this.stepActor(project, step, actor)
      this.openStep(project, step)
      const answers = clean(data)
      const missing = stepMissing(project, step, answers)
      if (missing.length) throw new ProjectError(`Stage ${stepById(step).code} needs a few more details`, missing)
      const blocker = stepBlocker(step, answers)
      if (blocker) throw new ProjectError(blocker)
      const at = now().toISOString()
      project.steps[step] = { data: answers, savedAt: at, completedAt: at, completedBy: actor.name }
      const def = stepById(step)
      this.log(project, actor, 'Stage done', `Stage ${def.code}: ${def.title}.`)
      if (step === 's9') {
        const no = finalInspectionNoItems(project)
        if (no.length) this.log(project, actor, 'Defects recorded', `${no.length} item${no.length > 1 ? 's' : ''} of the final quality inspection need rectification; they go on the snag list (stage 10).`)
      }
      if (step === 's13') this.log(project, actor, 'Project handed over', `Keys, documents and warranties handed over to ${project.customer.name} on ${answers.handedOverOn}. The Final Project Handover Certificate is signed by the customer, the contractor and KENNIX.`)
    })
  }

  /** Stage 2: the Head allocates (confirms or changes) the project manager. Later, a change needs a reason. */
  async allocate(journeyId: string, projectManagerId: string, note: string, actor: User) {
    this.change(state => {
      const project = this.project(state, journeyId, actor)
      if (actor.role !== 'head') throw new ProjectError('Only the Head of Project Management allocates the project manager')
      if (!isStepDone(project, 's1')) throw new ProjectError('Allocation is stage 2: verify the handover documents (stage 1) first')
      const target = previewUsers.find(user => user.id === projectManagerId && user.role === 'project_manager')
      if (!target) throw new ProjectError('Choose a project manager')
      const from = previewUsers.find(user => user.id === project.projectManagerId)?.name ?? project.projectManagerId
      if (project.allocation) {
        if (target.id === project.projectManagerId) throw new ProjectError(`Already with ${target.name}`)
        atLeast(note, 3, 'Give a reason for the change')
        project.projectManagerId = target.id
        project.allocation = { at: now().toISOString(), by: actor.name, note: note.trim() }
        this.log(project, actor, 'Project manager changed', `${from} → ${target.name}: ${note.trim()}`)
        return
      }
      project.projectManagerId = target.id
      project.allocation = { at: now().toISOString(), by: actor.name, note: note.trim() }
      this.log(project, actor, 'Project manager assigned', target.name === from
        ? `${target.name} confirmed as project manager (named at the Architecture handover meeting).${note.trim() ? ` ${note.trim()}` : ''}`
        : `${target.name} assigned as project manager (instead of ${from}, named at the Architecture handover meeting).${note.trim() ? ` ${note.trim()}` : ''}`)
    })
  }

  // --- Checkpoints 1, 3 and 4 ----------------------------------------------------------------

  private checkpointAt(project: Project, checkpoint: SignedCheckpointId) {
    const phase = currentPhase(project)
    if (phase?.checkpoint !== checkpoint) throw new ProjectError(`${PHASES.find(item => item.checkpoint === checkpoint)!.label} isn't open: finish the stages before it first`)
    project.checkpoints[checkpoint] ??= { returns: [] }
    return project.checkpoints[checkpoint]!
  }

  async requestSignOff(journeyId: string, checkpoint: SignedCheckpointId, note: string, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      const record = this.checkpointAt(project, checkpoint)
      if (record.requested) throw new ProjectError('Sign-off is already requested')
      const missing = checkpointMissing(project, checkpoint)
      if (missing.length) throw new ProjectError('Not ready for sign-off yet', missing)
      record.requested = { at: now().toISOString(), by: actor.name, note: note.trim() }
      this.log(project, actor, 'Sign-off requested', `${PHASES.find(item => item.checkpoint === checkpoint)!.label}: waiting for ${signerLabel(checkpoint)}.`)
    })
  }

  async signOff(journeyId: string, checkpoint: SignedCheckpointId, note: string, actor: User) {
    this.change(state => {
      const project = this.project(state, journeyId, actor)
      const record = this.checkpointAt(project, checkpoint)
      if (!record.requested) throw new ProjectError('The project manager hasn’t asked for sign-off yet')
      if (!canSignOff(actor, project, checkpoint)) throw new ProjectError(actor.id === project.projectManagerId ? 'You can’t sign off your own project' : `Only ${signerLabel(checkpoint)} can sign this off`)
      const missing = checkpointMissing(project, checkpoint)
      if (missing.length) throw new ProjectError('Not ready for sign-off', missing)
      record.signedOff = { at: now().toISOString(), by: actor.name, note: note.trim() }
      const phase = PHASES.find(item => item.checkpoint === checkpoint)!
      this.log(project, actor, 'Checkpoint signed off', `${phase.label}: ${phase.title}. ${CHECKPOINTS[checkpoint].clears}`)
    })
  }

  async sendBack(journeyId: string, checkpoint: SignedCheckpointId, reason: string, actor: User) {
    this.change(state => {
      const project = this.project(state, journeyId, actor)
      const record = this.checkpointAt(project, checkpoint)
      if (!record.requested) throw new ProjectError('There is no sign-off request to send back')
      if (!canSignOff(actor, project, checkpoint)) throw new ProjectError('Only the person who can sign off can send it back')
      atLeast(reason, 5, 'Say what needs to change')
      record.returns.push({ at: now().toISOString(), by: actor.name, reason: reason.trim() })
      delete record.requested
      this.log(project, actor, 'Sent back', `${PHASES.find(item => item.checkpoint === checkpoint)!.label}: ${reason.trim()}`)
    })
  }

  // --- Construction cycle: stages 5–8 ----------------------------------------------------------

  /** Stage 5 begins: the contractor starts work on site after checkpoint 1. */
  async startConstruction(journeyId: string, startedOn: string, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      if (!isCheckpointDone(project, 'cp1')) throw new ProjectError('Construction starts after checkpoint 1 (construction commencement clearance)')
      if (project.construction.startedAt) throw new ProjectError('Construction has already started')
      notFuture(startedOn, 'start date')
      if (startedOn < project.checkpoints.cp1!.signedOff!.at.slice(0, 10)) throw new ProjectError('Construction can’t start before checkpoint 1 was signed off')
      project.construction.startedAt = `${startedOn}T09:00:00+05:30`
      project.construction.startedBy = actor.name
      this.log(project, actor, 'Construction started', `The contractor (${project.handover.contractor}) started work on site on ${startedOn}.`)
    })
  }

  async startStage(journeyId: string, stage: ConstructionStageId, startedOn: string, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      const missing = stageStartMissing(project, stage)
      if (missing.length) throw new ProjectError(`${constructionStage(stage).title} can’t start yet`, missing)
      notFuture(startedOn, 'start date')
      const index = CONSTRUCTION_STAGES.findIndex(item => item.id === stage)
      const earliest = index === 0 ? project.construction.startedAt! : project.construction.stages[CONSTRUCTION_STAGES[index - 1].id]!.cleared!.at
      if (timeOf(startedOn) < timeOf(earliest.slice(0, 10))) throw new ProjectError(index === 0 ? 'A stage can’t start before construction started' : 'A stage can’t start before the stage before it was cleared')
      const record = this.stageRecord(project, stage)
      record.startedAt = `${startedOn}T09:00:00+05:30`
      record.startedBy = actor.name
      this.log(project, actor, 'Stage started', `${constructionStage(stage).title} started on ${startedOn} (${constructionStage(stage).status}).`)
    })
  }

  /**
   * The project manager records which of the contractor's works for the stage are done, each with its date
   * (an empty date takes one off). Item 17: the inspection request waits for every work.
   */
  async recordWorks(journeyId: string, stage: ConstructionStageId, works: Record<string, string>, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      const locked = worksLocked(project, stage)
      if (locked) throw new ProjectError(locked)
      const record = project.construction.stages[stage]!
      const items = stageWorks(stage)
      const unknown = Object.keys(works).filter(key => !items.some(item => item.key === key))
      if (unknown.length) throw new ProjectError('Unknown work for this stage', unknown)
      const next = { ...record.works }
      const added: string[] = []
      const removed: string[] = []
      for (const item of items) {
        if (!(item.key in works)) continue
        const doneOn = works[item.key].trim()
        if (!doneOn) {
          if (next[item.key]) { delete next[item.key]; removed.push(item.label) }
          continue
        }
        if (!isValidDate(doneOn)) throw new ProjectError(`${item.label}: pick the date it was done`)
        notFuture(doneOn, `date for “${item.label}”`)
        if (doneOn < record.startedAt!.slice(0, 10)) throw new ProjectError(`${item.label}: it can’t be done before the stage started`)
        if (next[item.key]?.doneOn === doneOn) continue
        next[item.key] = { doneOn, by: actor.name, at: now().toISOString() }
        added.push(`${item.label} (${doneOn})`)
      }
      if (!added.length && !removed.length) throw new ProjectError('Tick the works the contractor has finished, with the date')
      record.works = next
      const count = `${Object.keys(next).length} of ${items.length} works done`
      this.log(project, actor, 'Works recorded', `${constructionStage(stage).title}: ${[added.length ? `done: ${added.join('; ')}` : '', removed.length ? `taken off: ${removed.join('; ')}` : ''].filter(Boolean).join(' · ')}. ${count}.`)
    })
  }

  /** Stage-wise quality approval: the contractor finishes, checks its own work (Level 1) and raises a Work Inspection Request. */
  async raiseInspection(journeyId: string, stage: ConstructionStageId, input: InspectionRequestInput, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      this.inConstruction(project)
      const record = project.construction.stages[stage]
      if (!record?.startedAt) throw new ProjectError(`${constructionStage(stage).title} hasn’t started`)
      if (record.cleared) throw new ProjectError(`${constructionStage(stage).title} is already cleared`)
      if (openNcr(project, stage)) throw new ProjectError('An NCR is open for this stage: record the rectification, which asks for reinspection')
      if (record.inspections.some(item => !item.result)) throw new ProjectError('An inspection request is already waiting for the Quality Engineer')
      const missing: string[] = []
      if (!isValidDate(input.workCompletedOn)) missing.push('Work completed on')
      if (!input.internalQcBy.trim()) missing.push('Contractor’s internal quality check done by')
      if (input.internalQcNotes.trim().length < 5) missing.push('What the contractor checked')
      if (!input.photos.trim()) missing.push('Photos of the completed work')
      const works = worksMissing(project, stage)
      if (works.length) throw new ProjectError('Record every work the contractor finished before asking for the inspection', works)
      if (missing.length) throw new ProjectError('The inspection request needs a few more details', missing)
      notFuture(input.workCompletedOn, 'completion date')
      if (input.workCompletedOn < record.startedAt.slice(0, 10)) throw new ProjectError('The work can’t be completed before the stage started')
      const lastWork = Object.values(record.works ?? {}).map(item => item.doneOn).sort().at(-1)
      if (lastWork && input.workCompletedOn < lastWork) throw new ProjectError('The stage can’t be completed before its last work was done')
      const all = Object.values(project.construction.stages).flatMap(item => item?.inspections ?? [])
      const inspection: Inspection = {
        id: nextNumber('WIR', all), requestedAt: now().toISOString(), requestedBy: actor.name, workCompletedOn: input.workCompletedOn,
        internalQc: { by: input.internalQcBy.trim(), notes: input.internalQcNotes.trim() }, photos: input.photos.trim(),
      }
      record.inspections.push(inspection)
      this.log(project, actor, 'Inspection requested', `${inspection.id}: ${constructionStage(stage).title} completed on ${input.workCompletedOn}; the contractor's internal check is done (Level 1).`)
    })
  }

  /** The Quality Engineer inspects (Level 2, with a Level 3 consultant where needed): cleared, or a Non-Conformance Report. */
  async recordInspection(journeyId: string, stage: ConstructionStageId, input: InspectionResultInput, actor: User) {
    this.change(state => {
      const project = this.quality(state, journeyId, actor)
      this.inConstruction(project)
      const record = project.construction.stages[stage]
      const inspection = record?.inspections.find(item => !item.result)
      if (!record || !inspection) throw new ProjectError('There is no inspection request waiting for this stage')
      const missing = inspectionMissing(stage, input.answers, { correctiveAction: input.correctiveAction, dueOn: input.dueOn })
      if (missing.length) throw new ProjectError('The inspection needs every checklist item answered', missing)
      const items = stageChecklist(stage)
      const answers = Object.fromEntries(items.map(item => [item.key, { answer: input.answers[item.key]!.answer!, comment: (input.answers[item.key]!.comment ?? '').trim() }]))
      const failed = items.filter(item => answers[item.key].answer === 'No')
      if (failed.length && input.dueOn < today()) throw new ProjectError('The rectify-by date can’t be in the past')
      const at = now().toISOString()
      inspection.result = { at, by: actor.name, answers, consultant: input.consultant.trim(), testReports: input.testReports.trim(), outcome: failed.length ? 'Non-conformance' : 'Cleared' }
      // The NCR this inspection followed up (after its rectification) is closed either way.
      const rectified = project.ncrs.find(ncr => ncr.stage === stage && !ncr.closed && ncr.rectified)
      if (rectified) rectified.closed = { at, by: actor.name }
      if (failed.length) {
        const ncr = { id: nextNumber('NCR', project.ncrs), stage, inspectionId: inspection.id, raisedAt: at, raisedBy: actor.name, items: failed.map(item => item.label), correctiveAction: input.correctiveAction.trim(), dueOn: input.dueOn }
        project.ncrs.push(ncr)
        this.log(project, actor, 'Non-conformance', `${ncr.id} on ${constructionStage(stage).title} (${inspection.id})${rectified ? `, reinspection of ${rectified.id} failed` : ''}: ${failed.map(item => item.label).join('; ')}. Rectify by ${input.dueOn}.`)
        return
      }
      record.cleared = { at, by: actor.name }
      // Stage 7: the milestone payment is requested from the customer at once and Finance collects it (CRM corrections 2).
      const all = Object.values(project.construction.stages).filter(item => item?.milestone.recommended).map(item => ({ id: item!.milestone.recommended!.reference }))
      record.milestone.recommended = { at, by: actor.name, amount: milestoneAmount(project, stage), note: 'Requested when the stage was cleared', reference: nextNumber('REC', all) }
      const definition = constructionStage(stage)
      this.log(project, actor, 'Quality clearance issued', `Checkpoint 2 for ${definition.title} (${inspection.id}): the work meets the approved quality standards. Milestone completion verified.`)
      this.log(project, actor, 'Payment requested', `${definition.title}: the customer’s ${definition.percent}% payment is requested; Finance collects it. The next stage starts once Finance confirms it.`)
    })
  }

  /** The contractor rectifies; the project manager records it, which raises the reinspection request. */
  async rectifyNcr(journeyId: string, ncrId: string, input: { notes: string; photos: string }, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      this.inConstruction(project)
      const ncr = project.ncrs.find(item => item.id === ncrId)
      if (!ncr || ncr.closed) throw new ProjectError('That NCR isn’t open')
      if (ncr.rectified) throw new ProjectError('The rectification is already recorded and waiting for reinspection')
      const missing = [...(input.notes.trim().length < 5 ? ['What the contractor rectified'] : []), ...(input.photos.trim() ? [] : ['Photos after rectification'])]
      if (missing.length) throw new ProjectError('The rectification needs a few more details', missing)
      const at = now().toISOString()
      ncr.rectified = { at, by: actor.name, notes: input.notes.trim(), photos: input.photos.trim() }
      const record = this.stageRecord(project, ncr.stage)
      const all = Object.values(project.construction.stages).flatMap(item => item?.inspections ?? [])
      const reinspection: Inspection = {
        id: nextNumber('WIR', all), requestedAt: at, requestedBy: actor.name, workCompletedOn: today(), reinspectionOf: ncr.id,
        internalQc: { by: project.handover.contractor, notes: input.notes.trim() }, photos: input.photos.trim(),
      }
      record.inspections.push(reinspection)
      this.log(project, actor, 'Rectified', `${ncr.id}: ${input.notes.trim()} Reinspection requested (${reinspection.id}).`)
    })
  }

  // --- Registers (stages 6A–6D and 8) ----------------------------------------------------------

  private registers(project: Project) {
    if (!registersOpen(project)) throw new ProjectError('Site registers open at stage 4 (site readiness) and close at the handover')
  }

  /** 6A: Daily, Weekly and Monthly Progress Reports. */
  async addReport(journeyId: string, input: ReportInput, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      if (!project.construction.startedAt) throw new ProjectError('Progress reports start with construction')
      if (isStepDone(project, 's13')) throw new ProjectError('The project is handed over')
      notFuture(input.date, 'report date')
      atLeast(input.workDone, 5, 'Describe the work done')
      if (!(input.manpower >= 0)) throw new ProjectError('Enter the manpower on site')
      const report: ProgressReport = {
        id: nextNumber(input.type, project.reports.filter(item => item.type === input.type)), type: input.type, date: input.date, stage: input.stage,
        workDone: input.workDone.trim(), manpower: Math.round(input.manpower), issues: input.issues.trim(), photos: input.photos.trim(),
        sharedWithCustomer: input.sharedWithCustomer, by: actor.name, createdAt: now().toISOString(),
      }
      project.reports.unshift(report)
      this.log(project, actor, 'Progress report', `${report.id} for ${input.date}${report.sharedWithCustomer ? ', shared with the customer' : ''}.`)
    })
  }

  /** 6B: Material Inspection Request, decided by the Quality Engineer into the Material Approval Register. */
  async raiseMaterial(journeyId: string, input: MaterialInput, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      this.registers(project)
      const missing = [['Material', input.material], ['Specification / brand', input.specification], ['Quantity', input.quantity], ['Supplier', input.supplier]].filter(([, value]) => !value.trim()).map(([label]) => label)
      if (missing.length) throw new ProjectError('The material inspection request needs a few more details', missing)
      notFuture(input.deliveredOn, 'delivery date')
      const item: MaterialInspection = { id: nextNumber('MIR', project.materials), material: input.material.trim(), specification: input.specification.trim(), quantity: input.quantity.trim(), supplier: input.supplier.trim(), deliveredOn: input.deliveredOn, raisedBy: actor.name, raisedAt: now().toISOString() }
      project.materials.unshift(item)
      this.log(project, actor, 'Material inspection requested', `${item.id}: ${item.material} (${item.specification}), ${item.quantity} from ${item.supplier}.`)
    })
  }

  async decideMaterial(journeyId: string, materialId: string, input: { status: 'Approved' | 'Rejected'; note: string; testReport: string }, actor: User) {
    this.change(state => {
      const project = this.quality(state, journeyId, actor)
      const item = project.materials.find(entry => entry.id === materialId)
      if (!item) throw new ProjectError('Material inspection request not found')
      if (item.decision) throw new ProjectError('Already decided')
      if (input.status === 'Rejected') atLeast(input.note, 5, 'Say why the material is rejected')
      item.decision = { status: input.status, at: now().toISOString(), by: actor.name, note: input.note.trim(), testReport: input.testReport.trim() }
      this.log(project, actor, `Material ${input.status.toLowerCase()}`, `${item.id}: ${item.material}${input.note.trim() ? `: ${input.note.trim()}` : ''}.`)
    })
  }

  /** 6B: Quality Test Report Register (the Quality Engineer or the project manager). */
  async addTest(journeyId: string, input: TestInput, actor: User) {
    this.change(state => {
      const project = this.project(state, journeyId, actor)
      if (!isQuality(actor) && !canManageProject(actor, project)) throw new ProjectError('Only the project team can add test reports')
      this.registers(project)
      const missing = [['Test', input.test], ['Laboratory', input.lab], ['Test report', input.report]].filter(([, value]) => !value.trim()).map(([label]) => label)
      if (missing.length) throw new ProjectError('The test report needs a few more details', missing)
      notFuture(input.sampledOn, 'sample date')
      if (input.result === 'Fail') atLeast(input.notes, 5, 'Say what failed and what happens next')
      const test: QualityTest = { id: nextNumber('TR', project.tests), test: input.test.trim(), stage: input.stage, sampledOn: input.sampledOn, lab: input.lab.trim(), result: input.result, report: input.report.trim(), notes: input.notes.trim(), by: actor.name, createdAt: now().toISOString() }
      project.tests.unshift(test)
      this.log(project, actor, 'Test report', `${test.id}: ${test.test}, ${test.result}.`)
    })
  }

  /** 6B: Site Safety Observation Register. */
  async addSafety(journeyId: string, input: { observation: string; severity: Priority; raisedOn: string }, actor: User) {
    this.change(state => {
      const project = this.project(state, journeyId, actor)
      if (!isQuality(actor) && !canManageProject(actor, project)) throw new ProjectError('Only the project team can record safety observations')
      this.registers(project)
      atLeast(input.observation, 5, 'Describe what was observed')
      notFuture(input.raisedOn, 'observation date')
      const item = { id: nextNumber('SO', project.safety), observation: input.observation.trim(), severity: input.severity, raisedOn: input.raisedOn, raisedBy: actor.name }
      project.safety.unshift(item)
      this.log(project, actor, 'Safety observation', `${item.id} (${item.severity}): ${item.observation}`)
    })
  }

  async closeSafety(journeyId: string, id: string, action: string, actor: User) {
    this.change(state => {
      const project = this.project(state, journeyId, actor)
      if (!isQuality(actor) && !canManageProject(actor, project)) throw new ProjectError('Only the project team can close safety observations')
      const item = project.safety.find(entry => entry.id === id)
      if (!item || item.closed) throw new ProjectError('That observation isn’t open')
      atLeast(action, 5, 'Say what was done about it')
      item.closed = { at: now().toISOString(), by: actor.name, action: action.trim() }
      this.log(project, actor, 'Safety observation closed', `${item.id}: ${action.trim()}`)
    })
  }

  /** 6D: Customer Communication Tracker. */
  async addCommunication(journeyId: string, input: { at: string; mode: CommunicationMode; summary: string }, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      notFuture(input.at, 'date')
      atLeast(input.summary, 5, 'Write what was discussed')
      project.communications.unshift({ id: makeId('COM'), at: input.at, mode: input.mode, summary: input.summary.trim(), by: actor.name })
      this.log(project, actor, 'Customer communication', `${input.mode}: ${input.summary.trim()}`)
    })
  }

  /** Stage 8: Design Change Request or Additional Work / Variation Order. */
  async raiseChange(journeyId: string, input: ChangeInput, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      if (!changesOpen(project)) throw new ProjectError('Changes can be raised until the customer accepts the house')
      if (!hasReached(project, 'p2')) throw new ProjectError('Changes start once the project manager is working on the project')
      atLeast(input.description, 5, 'Describe the change')
      atLeast(input.reason, 3, 'Give the reason')
      if (!(input.costImpact >= 0)) throw new ProjectError('Enter the cost impact (0 if none)')
      if (!(input.timeImpactDays >= 0)) throw new ProjectError('Enter the time impact in days (0 if none)')
      if (input.type === 'Additional work / variation order' && input.costImpact <= 0) throw new ProjectError('A variation order needs its cost')
      const prefix = input.type === 'Design change request' ? 'DCR' : 'VO'
      const change: ChangeRequest = {
        id: nextNumber(prefix, project.changes.filter(item => item.id.startsWith(`${prefix}-`))), type: input.type, raisedOn: today(), raisedBy: actor.name,
        requestedBy: input.requestedBy, description: input.description.trim(), reason: input.reason.trim(), costImpact: Math.round(input.costImpact), timeImpactDays: Math.round(input.timeImpactDays),
      }
      project.changes.unshift(change)
      this.log(project, actor, input.type === 'Design change request' ? 'Design change requested' : 'Variation order raised', `${change.id}: ${change.description} (${formatINR(change.costImpact)}, ${change.timeImpactDays} days).`)
    })
  }

  /** The customer's approval of a change (a parallel status field), before the Head decides. */
  async recordChangeApproval(journeyId: string, changeId: string, input: { at: string; mode: CommunicationMode }, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      const change = project.changes.find(item => item.id === changeId)
      if (!change || change.decision) throw new ProjectError('That change isn’t open')
      if (change.customerApproval) throw new ProjectError('The customer’s approval is already recorded')
      notFuture(input.at, 'approval date')
      change.customerApproval = { at: input.at, mode: input.mode, recordedBy: actor.name }
      this.log(project, actor, 'Customer approved a change', `${change.id} (${input.mode}).`)
    })
  }

  /** The Head of Project Management approves (after the customer) or rejects a change. */
  async decideChange(journeyId: string, changeId: string, input: { status: 'Approved' | 'Rejected'; note: string }, actor: User) {
    this.change(state => {
      const project = this.project(state, journeyId, actor)
      if (actor.role !== 'head') throw new ProjectError('Only the Head of Project Management decides changes')
      const change = project.changes.find(item => item.id === changeId)
      if (!change || change.decision) throw new ProjectError('That change isn’t open')
      if (input.status === 'Approved' && !change.customerApproval) throw new ProjectError('Record the customer’s approval first')
      if (input.status === 'Rejected') atLeast(input.note, 5, 'Say why it is rejected')
      change.decision = { status: input.status, at: now().toISOString(), by: actor.name, note: input.note.trim() }
      this.log(project, actor, `Change ${input.status.toLowerCase()}`, `${change.id}${input.status === 'Approved' && change.costImpact ? `: ${formatINR(change.costImpact)} added to the contract value` : ''}${input.note.trim() ? `. ${input.note.trim()}` : '.'}`)
    })
  }

  /** Stage 8: Customer Escalation Tracker. */
  async raiseEscalation(journeyId: string, input: { raisedOn: string; raisedBy: string; issue: string; priority: Priority }, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      notFuture(input.raisedOn, 'date')
      if (!input.raisedBy.trim()) throw new ProjectError('Who raised it?')
      atLeast(input.issue, 5, 'Describe the issue')
      const item: Escalation = { id: nextNumber('ESC', project.escalations), raisedOn: input.raisedOn, raisedBy: input.raisedBy.trim(), issue: input.issue.trim(), priority: input.priority, recordedBy: actor.name }
      project.escalations.unshift(item)
      this.log(project, actor, 'Escalation', `${item.id} (${item.priority}) from ${item.raisedBy}: ${item.issue}`)
    })
  }

  async resolveEscalation(journeyId: string, id: string, resolution: string, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      const item = project.escalations.find(entry => entry.id === id)
      if (!item || item.resolved) throw new ProjectError('That escalation isn’t open')
      atLeast(resolution, 5, 'Write the resolution')
      item.resolved = { at: now().toISOString(), by: actor.name, resolution: resolution.trim() }
      this.log(project, actor, 'Escalation resolved', `${item.id}: ${resolution.trim()}`)
    })
  }

  /** Project Risk Register (started at stage 3A). */
  async addRisk(journeyId: string, input: RiskInput, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      if (isStepDone(project, 's13')) throw new ProjectError('The project is handed over')
      atLeast(input.risk, 5, 'Describe the risk')
      atLeast(input.mitigation, 5, 'Describe the mitigation')
      if (!input.owner.trim()) throw new ProjectError('Who owns the risk?')
      const risk: Risk = { id: nextNumber('RISK', project.risks), risk: input.risk.trim(), impact: input.impact, likelihood: input.likelihood, mitigation: input.mitigation.trim(), owner: input.owner.trim(), status: 'Open', createdAt: now().toISOString() }
      project.risks.push(risk)
      this.log(project, actor, 'Risk added', `${risk.id}: ${risk.risk}`)
    })
  }

  async closeRisk(journeyId: string, id: string, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      const risk = project.risks.find(item => item.id === id)
      if (!risk || risk.status === 'Closed') throw new ProjectError('That risk isn’t open')
      risk.status = 'Closed'
      this.log(project, actor, 'Risk closed', `${risk.id}: ${risk.risk}`)
    })
  }

  // --- Snags (stage 10, and defects found at the walkthrough) -----------------------------------

  async addSnag(journeyId: string, input: SnagInput, actor: User) {
    this.change(state => {
      const project = this.project(state, journeyId, actor)
      if (!isQuality(actor) && !canManageProject(actor, project)) throw new ProjectError('Only the project team can add snags')
      const source = isStepOpen(project, 's10') ? 'Final inspection' : isStepOpen(project, 's11') ? 'Customer walkthrough' : null
      if (!source) throw new ProjectError('Snags are added at stage 10 (snag list) or at the customer walkthrough (stage 11)')
      const missing: string[] = []
      if (input.issue.trim().length < 3) missing.push('Issue identified')
      if (!input.location.trim()) missing.push('Location')
      if (!input.owner.trim()) missing.push('Owner (contractor’s person)')
      if (!isValidDate(input.targetDate)) missing.push('Target completion date')
      if (!input.beforePhoto.trim()) missing.push('Before photograph')
      if (missing.length) throw new ProjectError('The snag needs a few more details', missing)
      if (input.targetDate < today()) throw new ProjectError('The target date can’t be in the past')
      if (input.checklistItem && !finalInspectionNoItems(project).some(item => item.key === input.checklistItem)) throw new ProjectError('Link the snag to an item the final inspection marked No')
      const snag: Snag = {
        id: nextNumber('SN', project.snags), issue: input.issue.trim(), location: input.location.trim(), priority: input.priority, owner: input.owner.trim(), targetDate: input.targetDate,
        beforePhoto: input.beforePhoto.trim(), source, checklistItem: source === 'Final inspection' ? input.checklistItem : '', status: 'Open', raisedBy: actor.name, raisedAt: now().toISOString(), reopened: [],
      }
      project.snags.push(snag)
      this.log(project, actor, 'Snag added', `${snag.id} (${snag.priority}): ${snag.issue}, ${snag.location}. Owner ${snag.owner}, by ${snag.targetDate}.`)
    })
  }

  private snag(project: Project, id: string) {
    const snag = project.snags.find(item => item.id === id)
    if (!snag) throw new ProjectError('Snag not found')
    if (snag.status === 'Closed') throw new ProjectError(`${snag.id} is closed`)
    return snag
  }

  /** The contractor starts on it (In progress). */
  async startSnag(journeyId: string, id: string, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      const snag = this.snag(project, id)
      if (snag.status !== 'Open') throw new ProjectError(`${snag.id} is already in progress`)
      snag.status = 'In progress'
      this.log(project, actor, 'Snag in progress', `${snag.id}: ${snag.issue}.`)
    })
  }

  /** The contractor has rectified it: the after photograph, then KENNIX reinspects. */
  async rectifySnag(journeyId: string, id: string, input: { afterPhoto: string; notes: string }, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      const snag = this.snag(project, id)
      if (snag.rectified) throw new ProjectError(`${snag.id} is waiting for reinspection`)
      if (!input.afterPhoto.trim()) throw new ProjectError('Attach the after photograph')
      snag.status = 'In progress'
      snag.rectified = { at: now().toISOString(), by: actor.name, afterPhoto: input.afterPhoto.trim(), notes: input.notes.trim() }
      this.log(project, actor, 'Snag rectified', `${snag.id}: waiting for KENNIX reinspection.`)
    })
  }

  /** KENNIX reinspection by the Quality Engineer: close it with evidence, or reopen it. */
  async reinspectSnag(journeyId: string, id: string, input: { passed: boolean; evidence: string; note: string }, actor: User) {
    this.change(state => {
      const project = this.quality(state, journeyId, actor)
      const snag = this.snag(project, id)
      if (!snag.rectified) throw new ProjectError('The rectification (after photograph) comes before reinspection')
      if (input.passed) {
        if (!input.evidence.trim()) throw new ProjectError('Attach the reinspection evidence')
        snag.reinspection = { at: now().toISOString(), by: actor.name, evidence: input.evidence.trim(), note: input.note.trim() }
        snag.status = 'Closed'
        this.log(project, actor, 'Snag closed', `${snag.id}: reinspected and closed.`)
        return
      }
      atLeast(input.note, 5, 'Say what is still wrong')
      snag.reopened.push({ at: now().toISOString(), by: actor.name, note: input.note.trim() })
      snag.rectified = undefined
      snag.status = 'Open'
      this.log(project, actor, 'Snag reopened', `${snag.id}: ${input.note.trim()}`)
    })
  }

  // --- Finance, in the browser preview only ---------------------------------------------------

  /**
   * The browser preview has no Finance team, so a stand-in moves the demo on: it confirms a cleared stage's milestone
   * payment, or the final settlement and stage 12A, or signs the NOC, as Finance would in its own portal. On the
   * backend (API mode) only Finance and the super admin can do these.
   */
  async previewFinance(journeyId: string, action: { kind: 'milestone'; stage: ConstructionStageId } | { kind: 'settlement' } | { kind: 'noc' }, actor: User) {
    void actor
    const finance = 'Rohini Iyer (Finance, preview)'
    this.change(state => {
      const project = state.projects.find(item => item.journeyId === journeyId)
      if (!project) throw new ProjectError('Project not found')
      const at = now().toISOString()
      if (action.kind === 'milestone') {
        const record = project.construction.stages[action.stage]
        if (!record?.cleared || record.milestone.received) throw new ProjectError('There is no payment for Finance to confirm on this stage')
        record.milestone.received = { at, reference: `PREVIEW-${action.stage.toUpperCase()}`, recordedBy: finance, amount: record.milestone.recommended?.amount ?? milestoneAmount(project, action.stage) }
        this.log(project, { name: finance } as User, 'Payment confirmed by Finance', `${constructionStage(action.stage).title} (${constructionStage(action.stage).percent}%): Finance confirmed the payment.`)
        return
      }
      if (action.kind === 'settlement') {
        if (!isStepDone(project, 's11') || isStepDone(project, 's12a')) throw new ProjectError('The final settlement isn’t with Finance')
        const unpaid = CONSTRUCTION_STAGES.filter(stage => !project.construction.stages[stage.id]?.milestone.received)
        if (unpaid.length) throw new ProjectError('Finance confirms every milestone payment first', unpaid.map(stage => stage.title))
        const { balance } = moneySummary(project)
        if (balance > 0) project.settlements.push({ id: makeId('PAY'), amount: balance, reference: 'PREVIEW-SETTLEMENT', paidAt: today(), recordedBy: finance })
        project.steps.s12a = { data: { statement: 'Final-financial-reconciliation.pdf', notes: '' }, savedAt: at, completedAt: at, completedBy: finance }
        this.log(project, { name: finance } as User, 'Stage done', 'Stage 12A: Finance completed the final financial reconciliation (balance nil).')
        return
      }
      if (!isStepDone(project, 's12a') || project.noc) throw new ProjectError('Finance signs the NOC after the final financial reconciliation')
      project.noc = { number: project.journeyId.replace('KX-', 'KX-NOC-'), signedBy: finance, signedAt: at, remarks: '' }
      this.log(project, { name: finance } as User, 'NOC signed by Finance', `${project.noc.number}: Finance signed the project completion and release certificate (no dues). Checkpoint 4 can be signed off.`)
    })
  }

  // --- Stage 14: warranty support and closure -------------------------------------------------

  /** Opens the Warranty & Defect Liability Register: 12 months from the handover date. */
  async startWarranty(journeyId: string, input: { contact: string; register: string }, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      if (!isStepDone(project, 's13')) throw new ProjectError('Warranty support starts after the final handover (stage 13)')
      if (project.warranty) throw new ProjectError('Warranty support is already active')
      const missing = [...(input.contact.trim() ? [] : ['Customer support contact']), ...(input.register.trim() ? [] : ['Warranty & Defect Liability Register'])]
      if (missing.length) throw new ProjectError('Warranty support needs a few more details', missing)
      const startsOn = project.steps.s13!.data.handedOverOn
      project.warranty = { startsOn, endsOn: warrantyEnds(startsOn), contact: input.contact.trim(), register: input.register.trim(), by: actor.name, at: now().toISOString() }
      this.log(project, actor, 'Warranty support active', `Defect liability period ${startsOn} to ${project.warranty.endsOn}; customer support: ${project.warranty.contact}.`)
    })
  }

  /** Post-Construction Service Request Tracker. */
  async addServiceRequest(journeyId: string, input: ServiceRequestInput, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      if (!project.warranty) throw new ProjectError('Service requests are tracked once warranty support is active')
      notFuture(input.reportedOn, 'reported date')
      atLeast(input.issue, 5, 'Describe the issue')
      if (!input.location.trim()) throw new ProjectError('Enter the location')
      const request: ServiceRequest = {
        id: nextNumber('SR', project.serviceRequests), reportedOn: input.reportedOn, issue: input.issue.trim(), location: input.location.trim(), category: input.category,
        priority: input.priority, underLiability: input.reportedOn <= project.warranty.endsOn, recordedBy: actor.name, status: 'Open',
      }
      project.serviceRequests.unshift(request)
      this.log(project, actor, 'Service request', `${request.id} (${request.category}, ${request.priority}): ${request.issue}${request.underLiability ? ' Within the defect liability period: the contractor rectifies it.' : ''}`)
    })
  }

  async updateServiceRequest(journeyId: string, id: string, input: { status: 'In progress' | 'Closed'; notes: string }, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      const request = project.serviceRequests.find(item => item.id === id)
      if (!request || request.status === 'Closed') throw new ProjectError('That service request isn’t open')
      if (input.status === 'In progress') {
        if (request.status === 'In progress') throw new ProjectError('Already in progress')
        request.status = 'In progress'
        this.log(project, actor, 'Service request in progress', `${request.id}.`)
        return
      }
      atLeast(input.notes, 5, 'Write how it was resolved')
      request.status = 'Closed'
      request.resolution = { at: now().toISOString(), by: actor.name, notes: input.notes.trim() }
      this.log(project, actor, 'Service request closed', `${request.id}: ${input.notes.trim()}`)
    })
  }

  async closeProject(journeyId: string, notes: string, actor: User) {
    this.change(state => {
      const project = this.managed(state, journeyId, actor)
      const missing = closeMissing(project)
      if (missing.length) throw new ProjectError('The project can’t be closed yet', missing)
      atLeast(notes, 5, 'Add closing notes')
      project.closed = { at: now().toISOString(), by: actor.name, notes: notes.trim() }
      this.log(project, actor, 'Project closed', notes.trim())
    })
  }

  // --- Notes ---------------------------------------------------------------------------------

  async addComment(journeyId: string, text: string, actor: User) {
    this.change(state => {
      const project = this.project(state, journeyId, actor)
      atLeast(text, 3, 'Write a comment first')
      project.comments.push({ id: makeId('CMT'), text: text.trim(), author: actor.name, createdAt: now().toISOString() })
    })
  }

  /** The preview keeps the file name only (the live site uploads it; CRM corrections, item 10). */
  async uploadFile(_journeyId: string, file: File): Promise<string> {
    return file.name
  }

  /** The live site opens a file through a five-minute link; the preview has no files to open. */
  async fileLink(_fileId: string): Promise<string> {
    throw new ProjectError('The preview keeps file names only; files open on the live site')
  }
}

/** Trims every answer. */
function clean(data: Record<string, string>) {
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, (value ?? '').trim()]))
}

/** `VITE_DATA_MODE=api` uses the KENNIX backend; anything else keeps the browser preview. */
export const DATA_MODE: 'local' | 'api' = import.meta.env.VITE_DATA_MODE === 'api' ? 'api' : 'local'

export type ProjectService = Pick<LocalProjectManagementService, keyof LocalProjectManagementService>

export const projectService: ProjectService = DATA_MODE === 'api' ? new ApiProjectManagementService() : new LocalProjectManagementService()
