import { beforeEach, describe, expect, it } from 'vitest'
import { ARCHITECTURE_DEMO_JOURNEYS, createInitialState, previewUsers } from '../data/fixtures'
import {
  COMMON_CHECKS, CONSTRUCTION_STAGES, CRM_STATUSES, FINAL_INSPECTION, FINAL_SECTIONS, FINAL_SETTLEMENT_PERCENT, HANDOVER_KIT, HOLD_POINTS, INITIAL_PERCENT,
  MANDATORY_DOCUMENTS, QUALITY_LEVELS, stageChecklist, stageWorks, WALKTHROUGH_ACTIVITIES,
} from '../lib/checklists'
import {
  canDoStep, canSignOff, CHECKPOINTS, checkpointMissing, constructionStageState, crmStatus, currentPhase, documentRegister, isStepDone, isStepOpen, moneySummary, paidPercent, PHASES, plannedVsActual,
  stageStartMissing, statusFields, stepMissing, STEPS, visibleProjects,
} from '../lib/rules'
import { STORAGE_KEY, ProjectError, LocalProjectManagementService } from '../services/projectService'
import { today } from '../lib/utils'
import type { Answer, Project, ProjectManagementState } from '../types'

const [rajat, sahil, anjali, deepak] = previewUsers
const service = new LocalProjectManagementService()
const project = async (journeyId: string) => (await service.getState()).projects.find(item => item.journeyId === journeyId)!
const status = async (journeyId: string) => crmStatus(await project(journeyId)).status
const refused = async (work: Promise<unknown>, message: RegExp) => {
  await expect(work).rejects.toBeInstanceOf(ProjectError)
  await expect(work).rejects.toThrow(message)
}
/** Changes the saved demo data before a test. */
const edit = (change: (state: ProjectManagementState) => void) => {
  const state = createInitialState()
  change(state)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}
const byId = (state: ProjectManagementState, journeyId: string) => state.projects.find(item => item.journeyId === journeyId)!
const allYes = (keys: { key: string }[]) => Object.fromEntries(keys.map(item => [item.key, 'Yes']))
const answers = (stage: Parameters<typeof stageChecklist>[0], failures: Record<string, string> = {}) =>
  Object.fromEntries(stageChecklist(stage).map(item => [item.key, failures[item.key] ? { answer: 'No' as Answer, comment: failures[item.key] } : { answer: 'Yes' as Answer, comment: '' }]))

beforeEach(() => localStorage.clear())

describe('the document', () => {
  it('has the 14 stages and 4 approval checkpoints of the master process flow, in order', () => {
    expect(PHASES.map(phase => phase.label)).toEqual([
      'Stage 1', 'Stage 2', 'Stage 3', 'Stage 4', 'Checkpoint 1', 'Stages 5–8', 'Stage 9', 'Stage 10', 'Checkpoint 3', 'Stage 11', 'Stage 12', 'Checkpoint 4', 'Stage 13', 'Stage 14',
    ])
    expect(STEPS.map(step => step.code)).toEqual(['1', '2', '3A', '3B', '4', '9', '10', '11', '12A', '12B', '13'])
    expect(PHASES.find(phase => phase.id === 'cp1')!.title).toBe('Construction Commencement Clearance')
    expect(PHASES.find(phase => phase.id === 'cp3')!.title).toBe('Final Quality & Completion Clearance')
    expect(PHASES.find(phase => phase.id === 'cp4')!.title).toBe('Customer Acceptance & Handover Readiness')
    expect(CHECKPOINTS.cp1.signer).toBe('head')
    expect(CHECKPOINTS.cp3.signer).toBe('quality_engineer')
    expect(CHECKPOINTS.cp4.signer).toBe('head')
  })

  it('keeps every list from the document', () => {
    expect(MANDATORY_DOCUMENTS).toHaveLength(35)
    expect(MANDATORY_DOCUMENTS[0]).toBe('Architecture to Project Management Handover Checklist')
    expect(MANDATORY_DOCUMENTS[34]).toBe('Post-Construction Service Request Tracker')
    expect(CRM_STATUSES).toHaveLength(32)
    expect(CRM_STATUSES.find(item => item.status === 'Quality Inspection Pending')!.owner).toBe('Quality Team (Third Party)')
    expect(QUALITY_LEVELS.map(level => level.party)).toEqual(['Contractor', 'KENNIX Project Management & Quality Team', 'Qualified Technical Consultant / Third-Party Auditor'])
    expect(HOLD_POINTS).toHaveLength(11)
    expect(FINAL_SECTIONS).toEqual(['Civil & Structural', 'Waterproofing & Plumbing', 'Electrical & Safety', 'Interior & Exterior Finishing', 'Documentation & Compliance'])
    expect(FINAL_SECTIONS.map(section => FINAL_INSPECTION.filter(item => item.group === section).length)).toEqual([6, 6, 6, 7, 6])
    expect(WALKTHROUGH_ACTIVITIES).toHaveLength(11)
    expect(HANDOVER_KIT).toHaveLength(24)
    expect(HANDOVER_KIT.filter(item => item.allowNA).map(item => item.label)).toEqual(['As-built drawings for other applicable services', 'Applicable completion certificate', 'Applicable occupancy certificate'])
  })

  it('has one construction stage per CRM construction status, with the payment schedule adding up to 100%', () => {
    for (const stage of CONSTRUCTION_STAGES) expect(CRM_STATUSES.map(item => item.status)).toContain(stage.status)
    expect(CONSTRUCTION_STAGES.reduce((total, stage) => total + stage.percent, 0) + INITIAL_PERCENT + FINAL_SETTLEMENT_PERCENT).toBe(100)
  })

  it('puts the contractor’s works first, then each hold point in its construction stage, then the five common checks', () => {
    const holds = (stage: Parameters<typeof stageChecklist>[0]) => stageChecklist(stage).filter(item => item.key.startsWith('HP')).map(item => item.key)
    const works = (stage: Parameters<typeof stageChecklist>[0]) => stageWorks(stage).map(item => item.key)
    expect(stageChecklist('foundation').map(item => item.key)).toEqual([...works('foundation'), 'HP1', 'HP2', 'HP3', ...COMMON_CHECKS.map(item => item.key)])
    expect(holds('structure')).toEqual(['HP4', 'HP5'])
    expect(holds('mep')).toEqual(['HP6', 'HP7', 'HP9'])
    expect(holds('waterproofing')).toEqual(['HP8'])
    expect(holds('finishing')).toEqual(['HP10'])
    expect(stageChecklist('plinth')).toHaveLength(stageWorks('plinth').length + 5)
    for (const stage of CONSTRUCTION_STAGES) expect(stageWorks(stage.id).length).toBeGreaterThanOrEqual(5)
    expect(HOLD_POINTS.find(point => point.number === 11)!.stage).toBe('s9')
  })
})

describe('demo data', () => {
  const state = createInitialState()

  it('continues the Architecture demo: Sunita Rana handed over, Devinder Grewal arriving', () => {
    const ids = [...state.projects.map(item => item.journeyId), ...state.incoming.map(item => item.journeyId)]
    for (const journeyId of ARCHITECTURE_DEMO_JOURNEYS) expect(ids).toContain(journeyId)
    const sunita = byId(state, 'KX-2026-000139')
    expect(sunita.reference).toBe('KX-PR-2026-000139')
    expect(sunita.customer).toEqual({ name: 'Sunita Rana', mobile: '+91 9876500139', email: 'sunita.rana@example.com', location: 'Sector 15', city: 'Panchkula', state: 'Haryana', pincode: '134113' })
    expect(sunita.handover).toMatchObject({
      architect: 'Shreya Kulkarni', projectManager: 'Rajat Khurana', contractor: 'Shivalik Builders', salesOwner: 'Manish Kohli', packageType: 'Basic',
      meetingAt: '2026-11-08T06:30:00.000Z', handedOverAt: '2026-11-10T06:30:00.000Z',
      finalQuotation: { number: 'FQ-000139', amount: 1_29_00_000 }, agreement: { number: 'TPA-000139', signedOn: '2026-10-09' },
      approvals: { authority: 'MC Panchkula', permit: 'BP/000139/2026', approvedOn: '2026-10-24' }, initialPayment: { due: 25_80_000, received: 25_80_000, token: 2_00_000 },
    })
    expect(sunita.projectManagerId).toBe(rajat.id)
    expect(crmStatus(sunita).status).toBe('Documentation Verification In Progress')
    expect(state.incoming[0]).toMatchObject({ journeyId: 'KX-2026-000147', customer: { name: 'Devinder Grewal' }, architect: 'Farhan Siddiqui', finalQuotationNumber: 'FQ-000147' })
  })

  it('has a project at every part of the flow', () => {
    expect(Object.fromEntries(state.projects.map(item => [item.journeyId, crmStatus(item).status]))).toEqual({
      'KX-2026-000139': 'Documentation Verification In Progress',
      'KX-2026-000131': 'Documentation Verification In Progress',
      'KX-2026-000124': 'Construction Schedule Approved',
      'KX-2026-000117': 'Site Readiness In Progress',
      'KX-2026-000109': 'Site Readiness In Progress',
      'KX-2025-000452': 'Foundation In Progress',
      'KX-2025-000437': 'Quality Inspection Pending',
      'KX-2025-000421': 'Quality Rectification Pending',
      'KX-2025-000409': 'Milestone Payment Pending',
      'KX-2025-000398': 'Painting & Finishing In Progress',
      'KX-2025-000386': 'Construction Completed',
      'KX-2025-000371': 'Snag Rectification In Progress',
      'KX-2025-000355': 'Customer Walkthrough Pending',
      'KX-2025-000342': 'Final Settlement In Progress',
      'KX-2025-000328': 'Customer Acceptance Received',
      'KX-2025-000314': 'Ready for Handover',
      'KX-2024-000527': 'Warranty Support Active',
      'KX-2024-000388': 'Project Closed',
    })
  })

  it('keeps every date in order and in the past, and every reference in the KX-PR format', () => {
    for (const item of state.projects) {
      expect(item.reference).toMatch(/^KX-PR-20\d{2}-\d{6}$/)
      expect(item.reference).toBe(item.journeyId.replace('KX-', 'KX-PR-'))
      for (const activity of item.activities) expect(activity.createdAt <= '2026-11-16T04:30:00.000Z' && activity.createdAt >= item.receivedAt).toBe(true)
      const starts = CONSTRUCTION_STAGES.map(stage => item.construction.stages[stage.id]?.startedAt).filter(Boolean) as string[]
      expect(starts).toEqual([...starts].sort())
      for (const stage of CONSTRUCTION_STAGES) {
        const record = item.construction.stages[stage.id]
        if (record?.cleared) expect(record.cleared.at > record.startedAt!).toBe(true)
        if (record?.milestone.received) expect(record.milestone.received.at >= record.milestone.recommended!.at).toBe(true)
      }
    }
  })

  it('passes its own gates: every done stage and signed checkpoint has what it needs', () => {
    for (const item of state.projects) {
      for (const step of STEPS) {
        const record = item.steps[step.id]
        if (!record?.completedAt) continue
        const missing = stepMissing(item, step.id, record.data, today(new Date(record.completedAt)))
        expect([item.journeyId, step.id, missing]).toEqual([item.journeyId, step.id, []])
      }
      for (const checkpoint of ['cp1', 'cp3', 'cp4'] as const) {
        if (item.checkpoints[checkpoint]?.signedOff) expect([item.journeyId, checkpoint, checkpointMissing(item, checkpoint)]).toEqual([item.journeyId, checkpoint, []])
      }
    }
  })

  it('lists all 35 mandatory documents for each project', () => {
    const rohan = byId(state, 'KX-2025-000314')
    const register = documentRegister(rohan)
    expect(register.map(entry => entry.name)).toEqual([...MANDATORY_DOCUMENTS])
    expect(register.filter(entry => entry.status === 'Not yet').map(entry => entry.number)).toEqual([16, 17, 22, 23, 26, 32, 33, 34, 35])
    expect(documentRegister(byId(state, 'KX-2024-000388')).filter(entry => entry.status === 'Not yet').map(entry => entry.number)).toEqual([16, 17, 22, 23, 26])
  })
})

describe('visibility', () => {
  const state = createInitialState()
  it('shows project managers their own projects and the Quality Engineer and the Head every project', () => {
    expect(visibleProjects(state, rajat)).toHaveLength(10)
    expect(visibleProjects(state, sahil)).toHaveLength(8)
    expect(visibleProjects(state, anjali)).toHaveLength(18)
    expect(visibleProjects(state, deepak)).toHaveLength(18)
  })
  it('refuses another project manager’s project', async () => {
    await refused(service.addComment('KX-2026-000139', 'Hello there', sahil), /Project not found/)
  })
})

describe('stages 1 and 2: handover and kickoff', () => {
  it('verifies every handed-over document, then the Head allocates, then the kickoff', async () => {
    const sunita = await project('KX-2026-000139')
    await refused(service.completeStep('KX-2026-000139', 's1', sunita.steps.s1!.data, rajat), /Stage 1 needs/)
    const data = { ...sunita.steps.s1!.data, ...allYes((await import('../lib/checklists')).HANDOVER_CHECKLIST), H3: 'No', verifiedOn: '2026-11-16', checklistFile: 'Handover-checklist.pdf' }
    await expect(service.completeStep('KX-2026-000139', 's1', data, rajat)).rejects.toMatchObject({ missing: ['MEP drawings (electrical, plumbing, mechanical) (marked No)'] })
    await refused(service.completeStep('KX-2026-000139', 's1', { ...data, H3: 'Yes' }, anjali), /recorded by the project’s project manager/)
    await refused(service.completeStep('KX-2026-000139', 's1', { ...data, H3: 'Yes', verifiedOn: '2026-11-20' }, rajat), /needs/)
    await service.completeStep('KX-2026-000139', 's1', { ...data, H3: 'Yes' }, rajat)
    expect(await status('KX-2026-000139')).toBe('Documentation Verification In Progress')
    await refused(service.saveStep('KX-2026-000139', 's1', {}, rajat), /done and frozen/)

    const kickoff = { A1: 'Yes', A2: 'Yes', A3: 'Yes', A4: 'Yes', meetingAt: '2026-11-16T04:00:00.000Z', minutes: 'Minutes.pdf', decisions: 'Scope and schedule agreed.', customerUpdates: 'Weekly report on WhatsApp' }
    await expect(service.completeStep('KX-2026-000139', 's2', kickoff, rajat)).rejects.toMatchObject({ missing: ['The Head of Project Management allocates the project manager'] })
    await refused(service.allocate('KX-2026-000139', rajat.id, '', rajat), /Only the Head/)
    await service.allocate('KX-2026-000139', rajat.id, '', deepak)
    expect(await status('KX-2026-000139')).toBe('Project Manager Assigned')
    await expect(service.completeStep('KX-2026-000139', 's2', { ...kickoff, A3: '' }, rajat)).rejects.toMatchObject({ missing: ['Architect'] })
    await service.completeStep('KX-2026-000139', 's2', kickoff, rajat)
    expect(await status('KX-2026-000139')).toBe('Kickoff Meeting Completed')
    // A later change of project manager needs a reason; the new one sees the project, the old one doesn't.
    await refused(service.allocate('KX-2026-000139', sahil.id, '', deepak), /reason/)
    await service.allocate('KX-2026-000139', sahil.id, 'Rajat is on leave for a month', deepak)
    await refused(service.addComment('KX-2026-000139', 'Hello there', rajat), /Project not found/)
    await service.addComment('KX-2026-000139', 'Taking over from Rajat', sahil)
  })

  it('allocates only after stage 1, and only to a project manager', async () => {
    edit(state => { byId(state, 'KX-2026-000139').steps.s1 = undefined })
    await refused(service.allocate('KX-2026-000139', rajat.id, '', deepak), /verify the handover documents/)
    await refused(service.allocate('KX-2026-000131', anjali.id, '', deepak), /Choose a project manager/)
    await service.allocate('KX-2026-000131', rajat.id, 'Sahil has six sites already', deepak)
    expect((await project('KX-2026-000131')).projectManagerId).toBe(rajat.id)
  })
})

describe('stage 3: planning and the quality plan', () => {
  it('needs a complete baseline schedule, in order, and the risk register', async () => {
    edit(state => {
      const p = byId(state, 'KX-2026-000124')
      p.steps.s3a = undefined
      p.steps.s3b = undefined
      p.risks = []
    })
    const plan: Record<string, string> = { plan: 'PMP.pdf', scheduleFile: 'Schedule.pdf', constructionStart: '2026-12-01' }
    let start = new Date('2026-12-01')
    for (const stage of CONSTRUCTION_STAGES) {
      plan[`${stage.id}Start`] = start.toISOString().slice(0, 10)
      start = new Date(start.getTime() + stage.days * 86_400_000)
      plan[`${stage.id}Finish`] = start.toISOString().slice(0, 10)
    }
    // 3B (the quality plan) waits for 3A: the plan and the schedule come first (CRM corrections 2, item 13).
    const itpFirst = { itp: 'ITP.pdf', qualityEngineer: 'Anjali Rao', consultant: 'StruCheck Consultants', lab: 'Punjab Testing Labs', holdPoints: 'All 11 hold points are in the ITP' }
    await refused(service.completeStep('KX-2026-000124', 's3b', itpFirst, anjali), /Stage 3B opens after stage 3A \(Construction Planning & Scheduling\) is done/)
    expect(isStepOpen(await project('KX-2026-000124'), 's3b')).toBe(false)
    const p = await project('KX-2026-000124')
    expect(stepMissing(p, 's3a', { ...plan, plinthFinish: '2026-12-02' })).toContain('Plinth Work: finish on or after the start')
    expect(stepMissing(p, 's3a', { ...plan, foundationStart: '2026-11-20' })).toContain('Foundation: starts on or after the construction start')
    await expect(service.completeStep('KX-2026-000124', 's3a', plan, rajat)).rejects.toMatchObject({ missing: ['At least one risk in the Project Risk Register'] })
    await service.addRisk('KX-2026-000124', { risk: 'Late steel delivery', impact: 'Medium', likelihood: 'Low', mitigation: 'Order two weeks early', owner: 'Rajat Khurana' }, rajat)
    await service.completeStep('KX-2026-000124', 's3a', plan, rajat)
    expect(await status('KX-2026-000124')).toBe('Construction Schedule Approved')
    // The Quality Engineer prepares the Inspection and Test Plan.
    const itp = { itp: 'ITP.pdf', qualityEngineer: 'Anjali Rao', consultant: 'StruCheck Consultants', lab: 'Punjab Testing Labs', holdPoints: 'All 11 hold points are in the ITP' }
    await refused(service.completeStep('KX-2026-000124', 's3b', { ...itp, holdPoints: '' }, anjali), /Stage 3B needs/)
    await service.completeStep('KX-2026-000124', 's3b', itp, anjali)
    expect(currentPhase(await project('KX-2026-000124'))!.id).toBe('p4')
    expect(await status('KX-2026-000124')).toBe('Site Readiness In Progress')
  })
})

describe('stage 4 and checkpoint 1', () => {
  it('needs every readiness check, then the Head clears construction', async () => {
    const mohit = await project('KX-2026-000117')
    expect(stepMissing(mohit, 's4')).toEqual(expect.arrayContaining(['Site inspected on', 'Site Inspection Report', 'Temporary water and power connection (marked No)', 'PPE for every worker']))
    // Jaspreet Bhullar (109): checkpoint 1 asked for.
    await refused(service.signOff('KX-2026-000109', 'cp1', '', rajat), /can’t sign off your own project/)
    await refused(service.signOff('KX-2026-000109', 'cp1', '', anjali), /Only the Head of Project Management/)
    await refused(service.startConstruction('KX-2026-000109', '2026-11-16', rajat), /after checkpoint 1/)
    await service.signOff('KX-2026-000109', 'cp1', 'Go ahead', deepak)
    expect(await status('KX-2026-000109')).toBe('Ready for Construction')
    await refused(service.startStage('KX-2026-000109', 'foundation', '2026-11-16', rajat), /can’t start yet/)
    await refused(service.startConstruction('KX-2026-000109', '2026-11-18', rajat), /future/)
    await service.startConstruction('KX-2026-000109', '2026-11-16', rajat)
    expect(await status('KX-2026-000109')).toBe('Construction Started')
    await service.startStage('KX-2026-000109', 'foundation', '2026-11-16', rajat)
    expect(await status('KX-2026-000109')).toBe('Foundation In Progress')
  })

  it('lets the Head send a checkpoint back with a reason', async () => {
    await refused(service.sendBack('KX-2026-000109', 'cp1', 'no', deepak), /Say what needs to change/)
    await service.sendBack('KX-2026-000109', 'cp1', 'Barricading on the east side is missing.', deepak)
    const jaspreet = await project('KX-2026-000109')
    expect(jaspreet.checkpoints.cp1!.requested).toBeUndefined()
    expect(jaspreet.checkpoints.cp1!.returns).toHaveLength(1)
    await service.requestSignOff('KX-2026-000109', 'cp1', 'Barricading done', rajat)
    expect((await project('KX-2026-000109')).checkpoints.cp1!.requested).toBeTruthy()
  })

  it('refuses sign-off while a high-severity safety observation is open', async () => {
    edit(state => { byId(state, 'KX-2026-000109').safety.push({ id: 'SO-001', observation: 'Open trench without barricade', severity: 'High', raisedOn: '2026-11-15', raisedBy: 'Anjali Rao' }) })
    await expect(service.signOff('KX-2026-000109', 'cp1', '', deepak)).rejects.toMatchObject({ missing: ['No open high-severity safety observation'] })
    await service.closeSafety('KX-2026-000109', 'SO-001', 'Barricade and signage put up', anjali)
    await service.signOff('KX-2026-000109', 'cp1', '', deepak)
  })
})

describe('the construction cycle (stages 5–8, checkpoint 2)', () => {
  it('goes through inspection, NCR, rectification, reinspection, clearance and the milestone payment', async () => {
    // Aman Chopra (452): foundation in progress.
    const request = { workCompletedOn: '2026-11-15', internalQcBy: 'Er. Harish Rawat', internalQcNotes: 'Levels, steel and cover checked.', photos: 'footings.jpg' }
    // Item 17: the project manager records the contractor's works before asking for the inspection.
    const works = stageWorks('foundation')
    await expect(service.raiseInspection('KX-2025-000452', 'foundation', request, sahil)).rejects.toMatchObject({ missing: works.map(item => `Work done: ${item.label}`) })
    await refused(service.recordWorks('KX-2025-000452', 'foundation', { W1: '2026-11-15' }, anjali), /project manager records this/)
    await refused(service.recordWorks('KX-2025-000452', 'foundation', { W1: '2026-11-17' }, sahil), /can’t be in the future/)
    await refused(service.recordWorks('KX-2025-000452', 'foundation', { W1: '2020-01-01' }, sahil), /before the stage started/)
    await refused(service.recordWorks('KX-2025-000452', 'foundation', { W99: '2026-11-15' }, sahil), /Unknown work/)
    await service.recordWorks('KX-2025-000452', 'foundation', { W1: '2026-11-14', W2: '2026-11-14' }, sahil)
    await expect(service.raiseInspection('KX-2025-000452', 'foundation', request, sahil)).rejects.toMatchObject({ missing: works.slice(2).map(item => `Work done: ${item.label}`) })
    await service.recordWorks('KX-2025-000452', 'foundation', { W2: '' }, sahil)
    expect(Object.keys((await project('KX-2025-000452')).construction.stages.foundation!.works!)).toEqual(['W1'])
    await service.recordWorks('KX-2025-000452', 'foundation', Object.fromEntries(works.map(item => [item.key, '2026-11-15'])), sahil)
    await refused(service.raiseInspection('KX-2025-000452', 'foundation', { ...request, workCompletedOn: '2026-11-14' }, sahil), /before its last work was done/)
    expect(stageChecklist('foundation').slice(0, works.length).map(item => item.group)).toEqual(works.map(() => 'Works done by the contractor'))
    await expect(service.raiseInspection('KX-2025-000452', 'foundation', { ...request, internalQcBy: '', photos: '' }, sahil)).rejects.toMatchObject({ missing: ['Contractor’s internal quality check done by', 'Photos of the completed work'] })
    await refused(service.raiseInspection('KX-2025-000452', 'foundation', request, anjali), /project manager records this/)
    await service.raiseInspection('KX-2025-000452', 'foundation', request, sahil)
    expect(await status('KX-2025-000452')).toBe('Quality Inspection Pending')
    await refused(service.raiseInspection('KX-2025-000452', 'foundation', request, sahil), /already waiting/)
    await refused(service.recordWorks('KX-2025-000452', 'foundation', { W1: '' }, sahil), /with the Quality Engineer/)

    const result = { consultant: 'StruCheck', testReports: '', correctiveAction: '', dueOn: '' }
    await refused(service.recordInspection('KX-2025-000452', 'foundation', { ...result, answers: answers('foundation') }, sahil), /Only the Quality Engineer/)
    await expect(service.recordInspection('KX-2025-000452', 'foundation', { ...result, answers: { ...answers('foundation'), HP3: { answer: 'No', comment: '' } } }, anjali))
      .rejects.toMatchObject({ missing: ['Hold point 3: Footing Reinforcement: say what is wrong', 'Corrective action for the contractor', 'Rectify by (date)'] })
    await service.recordInspection('KX-2025-000452', 'foundation', { ...result, answers: answers('foundation', { HP3: 'Cover blocks missing on F4 and F7' }), correctiveAction: 'Fix 50 mm cover blocks before pouring', dueOn: '2026-11-18' }, anjali)
    const failed = await project('KX-2025-000452')
    expect(crmStatus(failed).status).toBe('Quality Rectification Pending')
    expect(failed.ncrs).toHaveLength(1)
    expect(failed.ncrs[0]).toMatchObject({ id: 'NCR-001', items: ['Hold point 3: Footing Reinforcement'] })
    expect(statusFields(failed)[1].value).toBe('Rectification pending · NCR-001')
    await refused(service.raiseInspection('KX-2025-000452', 'foundation', request, sahil), /NCR is open/)
    expect(failed.construction.stages.foundation!.milestone.recommended).toBeUndefined()

    await service.rectifyNcr('KX-2025-000452', 'NCR-001', { notes: 'Cover blocks fixed on F4 and F7.', photos: 'cover-blocks.jpg' }, sahil)
    expect(await status('KX-2025-000452')).toBe('Quality Inspection Pending')
    await service.recordInspection('KX-2025-000452', 'foundation', { ...result, answers: answers('foundation') }, anjali)
    const cleared = await project('KX-2025-000452')
    // The clearance requests the customer's payment at once; Finance collects it (CRM corrections 2).
    expect(crmStatus(cleared).status).toBe('Milestone Payment Pending')
    expect(cleared.construction.stages.foundation!.milestone.recommended).toMatchObject({ by: 'Anjali Rao', reference: 'REC-001', note: 'Requested when the stage was cleared' })
    expect(statusFields(cleared)[2]).toMatchObject({ value: 'With Finance · Foundation 10%', tone: 'amber' })
    expect(statusFields(cleared).map(field => field.value).join(' ')).not.toMatch(/₹/)
    expect(cleared.ncrs[0].closed).toBeTruthy()
    expect(cleared.construction.stages.foundation!.inspections.map(item => [item.id, item.reinspectionOf ?? '', item.result?.outcome])).toEqual([['WIR-001', '', 'Non-conformance'], ['WIR-002', 'NCR-001', 'Cleared']])
    expect(stageStartMissing(cleared, 'plinth')).toEqual(['Foundation: Finance to confirm the customer’s 10% payment'])
    await expect(service.startStage('KX-2025-000452', 'plinth', '2026-11-16', sahil)).rejects.toMatchObject({ missing: ['Foundation: Finance to confirm the customer’s 10% payment'] })

    // The browser preview stands in for Finance, which confirms it in its own portal.
    await service.previewFinance('KX-2025-000452', { kind: 'milestone', stage: 'foundation' }, sahil)
    const paid = await project('KX-2025-000452')
    expect(paid.construction.stages.foundation!.milestone.received).toMatchObject({ recordedBy: 'Rohini Iyer (Finance, preview)' })
    expect(crmStatus(paid).status).toBe('Quality Inspection Cleared')
    expect(paidPercent(paid)).toBe(30)
    await service.startStage('KX-2025-000452', 'plinth', '2026-11-16', sahil)
    expect(await status('KX-2025-000452')).toBe('Plinth Work In Progress')
  })

  it('raises a new NCR when the reinspection fails, closing the earlier one', async () => {
    // Vivek Thakur (421): NCR-001 open on MEP (plumbing pressure test).
    await service.rectifyNcr('KX-2025-000421', 'NCR-001', { notes: 'Joint resealed on the first-floor line.', photos: 'joint.jpg' }, sahil)
    await refused(service.rectifyNcr('KX-2025-000421', 'NCR-001', { notes: 'Again', photos: 'x.jpg' }, sahil), /already recorded/)
    await service.recordInspection('KX-2025-000421', 'mep', { answers: answers('mep', { HP9: 'Still dropping 0.5 kg/cm² in 2 hours' }), consultant: '', testReports: 'Pressure-test-2.pdf', correctiveAction: 'Replace the elbow joint', dueOn: '2026-11-22' }, anjali)
    const vivek = await project('KX-2025-000421')
    expect(vivek.ncrs.map(ncr => [ncr.id, !!ncr.closed])).toEqual([['NCR-001', true], ['NCR-002', false]])
    expect(constructionStageState(vivek, 'mep')).toBe('Rectification pending')
  })

  it('starts the next stage only after the stage before it is cleared and Finance has confirmed its payment', async () => {
    // Ritika Jain (409): waterproofing cleared; its 5% payment is with Finance.
    const ritika = await project('KX-2025-000409')
    expect(constructionStageState(ritika, 'waterproofing')).toBe('Payment with Finance')
    expect(stageStartMissing(ritika, 'plastering')).toEqual(['Waterproofing: Finance to confirm the customer’s 5% payment'])
    await service.previewFinance('KX-2025-000409', { kind: 'milestone', stage: 'waterproofing' }, rajat)
    expect(stageStartMissing(await project('KX-2025-000409'), 'plastering')).toEqual([])
    expect(stageStartMissing(await project('KX-2025-000409'), 'flooring')).toEqual(['Plastering: quality clearance (checkpoint 2)'])
    await refused(service.startStage('KX-2025-000409', 'plastering', '2026-11-01', rajat), /before the stage before it was cleared/)
  })

  it('tracks planned against actual dates', () => {
    const rows = plannedVsActual(createInitialState().projects.find(item => item.journeyId === 'KX-2025-000409')!, '2026-11-16')
    expect(rows).toHaveLength(9)
    expect(rows[0].actualFinish && rows[0].delay).toBeTypeOf('number')
    expect(rows.at(-1)).toMatchObject({ actualStart: '', state: 'On track' })
  })
})

describe('changes and escalations (stage 8)', () => {
  it('needs the customer’s approval before the Head approves; an approved change adds to the contract value', async () => {
    // Gaurav Khanna (398): DCR-001 waiting for the customer.
    await refused(service.decideChange('KX-2025-000398', 'DCR-001', { status: 'Approved', note: '' }, sahil), /Only the Head/)
    await refused(service.decideChange('KX-2025-000398', 'DCR-001', { status: 'Approved', note: '' }, deepak), /customer’s approval first/)
    expect(statusFields(await project('KX-2025-000398'))[3].value).toBe('1 change awaiting the customer')
    await service.recordChangeApproval('KX-2025-000398', 'DCR-001', { at: '2026-11-15', mode: 'WhatsApp' }, sahil)
    expect(statusFields(await project('KX-2025-000398'))[3].value).toBe('1 change awaiting the Head')
    const before = moneySummary(await project('KX-2025-000398')).contractValue
    await service.decideChange('KX-2025-000398', 'DCR-001', { status: 'Approved', note: '' }, deepak)
    expect(moneySummary(await project('KX-2025-000398')).contractValue - before).toBe(1_85_000)
    await refused(service.raiseChange('KX-2025-000398', { type: 'Additional work / variation order', requestedBy: 'Customer', description: 'Extra wardrobe', reason: 'Customer', costImpact: 0, timeImpactDays: 0 }, sahil), /needs its cost/)
    await service.raiseChange('KX-2025-000398', { type: 'Additional work / variation order', requestedBy: 'Customer', description: 'Extra wardrobe in bedroom 3', reason: 'Customer', costImpact: 90_000, timeImpactDays: 3 }, sahil)
    expect((await project('KX-2025-000398')).changes[0].id).toBe('VO-001')
  })

  it('resolves an escalation with a resolution', async () => {
    await refused(service.resolveEscalation('KX-2025-000398', 'ESC-001', '', sahil), /resolution/)
    await service.resolveEscalation('KX-2025-000398', 'ESC-001', 'Second painting team on site from Monday.', sahil)
    expect(statusFields(await project('KX-2025-000398'))[4].value).toBe('None open')
  })
})

describe('stages 9 and 10: final inspection and snags', () => {
  it('is recorded by the Quality Engineer; every No needs a comment; hold point 11 must pass', async () => {
    // Kiran Bhatt (386): construction completed.
    const data: Record<string, string> = { ...allYes(FINAL_INSPECTION), inspectedOn: '2026-11-16', consultant: 'StruCheck', structuralReport: 'Final.pdf', hp11: 'Passed' }
    await refused(service.completeStep('KX-2025-000386', 's9', data, rajat), /recorded by the Quality Engineer/)
    await expect(service.completeStep('KX-2025-000386', 's9', { ...data, F8: 'No' }, anjali)).rejects.toMatchObject({ missing: ['No visible water leakage: say what is wrong'] })
    await refused(service.completeStep('KX-2025-000386', 's9', { ...data, hp11: 'Not passed' }, anjali), /Hold point 11 must pass/)
    await service.completeStep('KX-2025-000386', 's9', { ...data, F8: 'No', F8_note: 'Seepage below the kitchen sink' }, anjali)
    expect(await status('KX-2025-000386')).toBe('Snag Rectification In Progress')
    await expect(service.completeStep('KX-2025-000386', 's10', { closureReport: 'Closure.pdf' }, rajat)).rejects.toMatchObject({ missing: ['A snag for “No visible water leakage”'] })
  })

  it('needs every open change decided before the final inspection', async () => {
    edit(state => { byId(state, 'KX-2025-000386').changes.push({ id: 'DCR-001', type: 'Design change request', raisedOn: '2026-11-10', raisedBy: 'Rajat Khurana', requestedBy: 'Customer', description: 'Change the gate design', reason: 'Customer', costImpact: 0, timeImpactDays: 0 }) })
    const kiran = await project('KX-2025-000386')
    expect(stepMissing(kiran, 's9')).toContain('Decide every open change request (approved change requests reconciled)')
  })

  it('closes a snag only after rectification (after photo) and KENNIX reinspection with evidence', async () => {
    // Sanjay Kalra (371): the document's sample snag list.
    const sanjay = await project('KX-2025-000371')
    expect(sanjay.snags.map(snag => [snag.id, snag.issue, snag.location, snag.priority, snag.status])).toEqual([
      ['SN-001', 'Paint finishing issue', 'Living room', 'Low', 'Open'],
      ['SN-002', 'Water leakage', 'Master bathroom', 'High', 'In progress'],
      ['SN-003', 'Door alignment issue', 'Bedroom', 'Medium', 'Open'],
      ['SN-004', 'Hollow floor tile', 'Kitchen', 'Medium', 'Closed'],
      ['SN-005', 'Electrical socket not functioning', 'Study room', 'High', 'Open'],
      ['SN-006', 'Window sealing issue', 'Balcony', 'Medium', 'Closed'],
    ])
    await refused(service.reinspectSnag('KX-2025-000371', 'SN-001', { passed: true, evidence: 'x.jpg', note: '' }, anjali), /after photograph\) comes before/)
    await refused(service.rectifySnag('KX-2025-000371', 'SN-001', { afterPhoto: '', notes: '' }, rajat), /after photograph/)
    await expect(service.addSnag('KX-2025-000371', { issue: 'Loose skirting', location: '', priority: 'Low', owner: '', targetDate: '2026-11-20', beforePhoto: '', checklistItem: '' }, anjali)).rejects.toMatchObject({ missing: ['Location', 'Owner (contractor’s person)', 'Before photograph'] })
    await refused(service.addSnag('KX-2025-000371', { issue: 'Loose skirting', location: 'Hall', priority: 'Low', owner: 'Contractor', targetDate: '2026-11-10', beforePhoto: 'b.jpg', checklistItem: '' }, anjali), /target date can’t be in the past/)
    for (const id of ['SN-001', 'SN-002', 'SN-003', 'SN-005']) {
      await service.rectifySnag('KX-2025-000371', id, { afterPhoto: `${id}-after.jpg`, notes: 'Fixed' }, rajat)
      await refused(service.reinspectSnag('KX-2025-000371', id, { passed: true, evidence: '', note: '' }, anjali), /reinspection evidence/)
      await refused(service.reinspectSnag('KX-2025-000371', id, { passed: true, evidence: 'e.jpg', note: '' }, rajat), /Only the Quality Engineer/)
    }
    await service.reinspectSnag('KX-2025-000371', 'SN-002', { passed: false, evidence: '', note: 'Still damp after the hose test' }, anjali)
    expect((await project('KX-2025-000371')).snags[1]).toMatchObject({ status: 'Open', reopened: [{ note: 'Still damp after the hose test' }] })
    for (const id of ['SN-001', 'SN-003', 'SN-005']) await service.reinspectSnag('KX-2025-000371', id, { passed: true, evidence: `${id}-check.jpg`, note: '' }, anjali)
    await expect(service.completeStep('KX-2025-000371', 's10', { closureReport: 'Closure.pdf' }, rajat)).rejects.toMatchObject({ missing: ['1 snag still open (SN-002)'] })
    await service.rectifySnag('KX-2025-000371', 'SN-002', { afterPhoto: 'SN-002-after-2.jpg', notes: 'Waste coupling replaced' }, rajat)
    await service.reinspectSnag('KX-2025-000371', 'SN-002', { passed: true, evidence: 'SN-002-dry.jpg', note: '' }, anjali)
    await service.completeStep('KX-2025-000371', 's10', { closureReport: 'Closure.pdf' }, rajat)
    expect(await status('KX-2025-000371')).toBe('Final Inspection In Progress')
    // Checkpoint 3: the Quality Engineer signs off, not the Head.
    await service.requestSignOff('KX-2025-000371', 'cp3', 'All snags closed', rajat)
    await refused(service.signOff('KX-2025-000371', 'cp3', '', deepak), /Only the Quality Engineer/)
    await service.signOff('KX-2025-000371', 'cp3', '', anjali)
    expect(await status('KX-2025-000371')).toBe('Final Quality Clearance Received')
  })
})

describe('stages 11 and 12: walkthrough, settlement, documentation', () => {
  it('needs the defects the customer found fixed and the final reinspection done', async () => {
    // Lata Nair (355): walkthrough under way.
    const base = { ...allYes(WALKTHROUGH_ACTIVITIES), W9: 'N/A', walkthroughAt: '2026-11-15T05:30:00.000Z', acceptedOn: '2026-11-16', acceptanceForm: 'Acceptance.pdf', handoverDate: '2026-11-25' }
    await service.addSnag('KX-2025-000355', { issue: 'Scratch on the main door', location: 'Entrance', priority: 'Low', owner: 'Er. Vipin Yadav', targetDate: '2026-11-18', beforePhoto: 'door.jpg', checklistItem: '' }, sahil)
    const lata = await project('KX-2025-000355')
    expect(lata.snags.at(-1)).toMatchObject({ source: 'Customer walkthrough', id: 'SN-004' })
    expect(stepMissing(lata, 's11', base)).toEqual(['Rectify and reinspect the customer’s defects (SN-004)', 'Final reinspection: needed because the customer found defects'])
    expect(stepMissing(lata, 's11', { ...base, handoverDate: '2026-11-10' })).toContain('Final handover date: on or after the acceptance')
    await service.rectifySnag('KX-2025-000355', 'SN-004', { afterPhoto: 'door-after.jpg', notes: 'Polished' }, sahil)
    await service.reinspectSnag('KX-2025-000355', 'SN-004', { passed: true, evidence: 'door-ok.jpg', note: '' }, anjali)
    await service.completeStep('KX-2025-000355', 's11', { ...base, W9: 'Yes' }, sahil)
    expect(await status('KX-2025-000355')).toBe('Customer Acceptance Received')
  })

  it('leaves the final settlement and stage 12A to Finance, and checkpoint 4 waits for its NOC', async () => {
    // Harjit Walia (342): VO-001 (₹3.5 L) approved; 5% of ₹2.2 Cr = ₹11 L, all with Finance.
    const harjit = await project('KX-2025-000342')
    expect(moneySummary(harjit)).toMatchObject({ base: 2_20_00_000, variations: 3_50_000, finalSettlementDue: 14_50_000, balance: 14_50_000 })
    expect(statusFields(harjit)[2].value).toBe('Final settlement (5%) with Finance')
    expect(canDoStep(rajat, harjit, 's12a')).toBe(false)
    await refused(service.completeStep('KX-2025-000342', 's12a', { statement: 'Reconciliation.pdf' }, rajat), /Finance completes the final financial reconciliation/)
    await refused(service.previewFinance('KX-2025-000342', { kind: 'noc' }, rajat), /after the final financial reconciliation/)
    await service.previewFinance('KX-2025-000342', { kind: 'settlement' }, rajat)
    const settled = await project('KX-2025-000342')
    expect(moneySummary(settled).balance).toBe(0)
    expect(settled.steps.s12a?.completedBy).toBe('Rohini Iyer (Finance, preview)')
    expect(statusFields(settled)[2].value).toBe('Fully settled · NOC with Finance')
    const kit = { ...allYes(HANDOVER_KIT), handoverChecklist: 'Checklist.pdf' }
    await expect(service.completeStep('KX-2025-000342', 's12b', { ...kit, KIT1: 'N/A' }, rajat)).rejects.toMatchObject({ missing: ['Property keys (not optional)'] })
    await service.completeStep('KX-2025-000342', 's12b', { ...kit, KIT8: 'N/A' }, rajat)
    const ready = await project('KX-2025-000342')
    expect(currentPhase(ready)!.id).toBe('cp4')
    expect(checkpointMissing(ready, 'cp4')).toContain('NOC signed by Finance (no dues)')
    await service.previewFinance('KX-2025-000342', { kind: 'noc' }, rajat)
    const noc = (await project('KX-2025-000342')).noc
    expect(noc).toMatchObject({ number: 'KX-NOC-2025-000342' })
    expect(checkpointMissing(await project('KX-2025-000342'), 'cp4')).not.toContain('NOC signed by Finance (no dues)')
    expect(statusFields(await project('KX-2025-000342'))[2].value).toBe('No dues · NOC KX-NOC-2025-000342')
  })

  it('refuses the final settlement while a milestone payment is outstanding', async () => {
    edit(state => { byId(state, 'KX-2025-000342').construction.stages.finishing!.milestone.received = undefined })
    await expect(service.previewFinance('KX-2025-000342', { kind: 'settlement' }, rajat)).rejects.toMatchObject({ missing: ['Painting & Finishing'] })
  })
})

describe('checkpoint 4, handover, warranty and closure', () => {
  it('needs no open escalation for checkpoint 4, signed off by the Head', async () => {
    await service.raiseEscalation('KX-2025-000328', { raisedOn: '2026-11-15', raisedBy: 'Deepa Krishnan', issue: 'Wants the gate repainted before handover', priority: 'Medium' }, sahil)
    await expect(service.signOff('KX-2025-000328', 'cp4', '', deepak)).rejects.toMatchObject({ missing: ['No open customer escalation'] })
    await service.resolveEscalation('KX-2025-000328', 'ESC-001', 'Gate repainted on 16 Nov', sahil)
    await service.signOff('KX-2025-000328', 'cp4', '', deepak)
    expect(await status('KX-2025-000328')).toBe('Ready for Handover')
  })

  it('hands over with the certificate signed by all three parties, then starts the 12-month warranty', async () => {
    // Rohan Kapur (314): checkpoint 4 signed off; handover date agreed at the walkthrough.
    const rohan = await project('KX-2025-000314')
    const agreed = rohan.steps.s11!.data.handoverDate
    const data = { handedOverOn: '2026-11-16', keySets: '3 sets', kitHandedOver: 'Yes, all items', warranties: 'Yes', customerSigned: '2026-11-16', contractorSigned: '2026-11-16', kennixSigned: '', certificate: 'Certificate.pdf', rating: '5 · Excellent', feedbackForm: 'Feedback.pdf' }
    await expect(service.completeStep('KX-2025-000314', 's13', data, rajat)).rejects.toMatchObject({ missing: ['Certificate signed by KENNIX'] })
    expect(stepMissing(rohan, 's13', { ...data, kennixSigned: '2026-11-16', handedOverOn: '2026-11-01' })).toContain(`Handed over on: not before the agreed handover date (${agreed})`)
    await refused(service.startWarranty('KX-2025-000314', { contact: 'Support', register: 'Register.pdf' }, rajat), /after the final handover/)
    await service.completeStep('KX-2025-000314', 's13', { ...data, kennixSigned: '2026-11-16' }, rajat)
    expect(await status('KX-2025-000314')).toBe('Project Handed Over')
    await service.startWarranty('KX-2025-000314', { contact: 'KENNIX Customer Support', register: 'Register.pdf' }, rajat)
    const handed = await project('KX-2025-000314')
    expect(handed.warranty).toMatchObject({ startsOn: '2026-11-16', endsOn: '2027-11-16' })
    expect(crmStatus(handed).status).toBe('Warranty Support Active')
    await expect(service.closeProject('KX-2025-000314', 'All done here', rajat)).rejects.toMatchObject({ missing: ['The defect liability period ends on 2027-11-16'] })
  })

  it('tracks service requests and closes the project only after the period, with none open', async () => {
    // Anil Saxena (527): SR-002 in progress; liability until January 2027.
    await service.addServiceRequest('KX-2024-000527', { reportedOn: '2026-11-16', issue: 'Gate motor not working', location: 'Main gate', category: 'Electrical', priority: 'Medium' }, sahil)
    const anil = await project('KX-2024-000527')
    expect(anil.serviceRequests[0]).toMatchObject({ id: 'SR-003', underLiability: true, status: 'Open' })
    edit(state => {
      const p = byId(state, 'KX-2024-000527')
      p.warranty!.endsOn = '2026-11-15'
    })
    await expect(service.closeProject('KX-2024-000527', 'Period over', sahil)).rejects.toMatchObject({ missing: ['Close the open service requests (SR-002)'] })
    await refused(service.updateServiceRequest('KX-2024-000527', 'SR-002', { status: 'Closed', notes: '' }, sahil), /how it was resolved/)
    await service.updateServiceRequest('KX-2024-000527', 'SR-002', { status: 'Closed', notes: 'Terrace outlet resealed; wall repainted.' }, sahil)
    await service.closeProject('KX-2024-000527', 'Defect liability period over; customer satisfied.', sahil)
    expect(await status('KX-2024-000527')).toBe('Project Closed')
    expect(isStepDone(await project('KX-2024-000527'), 's13')).toBe(true)
  })

  it('keeps a closed project read-only', async () => {
    await refused(service.addComment('KX-2024-000388', 'One more thing', rajat), /closed and read-only/)
  })
})

describe('permissions', () => {
  it('signs off only with the right role, never on one’s own project', () => {
    const state = createInitialState()
    const jaspreet: Project = byId(state, 'KX-2026-000109')
    expect(canSignOff(deepak, jaspreet, 'cp1')).toBe(true)
    expect(canSignOff(anjali, jaspreet, 'cp1')).toBe(false)
    expect(canSignOff(rajat, jaspreet, 'cp1')).toBe(false)
    expect(canSignOff(anjali, jaspreet, 'cp3')).toBe(true)
  })
})

describe('“Still needed” links', () => {
  it('sends each item done on another tab to its register', async () => {
    const { missingTarget } = await import('../components/project/nav')
    const where = (item: string) => missingTarget(item) && `${missingTarget(item)!.tab}#${missingTarget(item)!.section}`
    expect(where('At least one risk in the Project Risk Register')).toBe('changes#pm-risks')
    expect(where('Decide every open change request (approved change requests reconciled)')).toBe('changes#pm-changes')
    expect(where('Decide every open change request')).toBe('changes#pm-changes')
    expect(where('No open customer escalation')).toBe('changes#pm-escalations')
    expect(where('Close every non-conformance report')).toBe('quality#pm-ncrs')
    expect(where('No open non-conformance report')).toBe('quality#pm-ncrs')
    expect(where('2 snags still open (SN-001, SN-002)')).toBe('quality#pm-snags')
    expect(where('Every snag closed after reinspection (stage 10)')).toBe('quality#pm-snags')
    expect(where('Rectify and reinspect the customer’s defects (SN-007)')).toBe('quality#pm-snags')
    expect(where('No open high-severity safety observation')).toBe('quality#pm-safety')
    expect(where('Milestone payments still to receive: Foundation')).toBe('construction#pm-construction')
    // Items filled in on the form itself have no link.
    expect(where('Construction start date')).toBeNull()
    expect(where('Handover documents verified (stage 1)')).toBeNull()
  })
})
