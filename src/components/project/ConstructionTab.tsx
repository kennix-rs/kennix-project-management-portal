import { BadgeIndianRupee, CheckCircle2, ClipboardCheck, FilePlus2, HardHat, ListChecks, Play, Wrench } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { useData } from '../../contexts/DataContext'
import { CONSTRUCTION_STAGES, type ConstructionStageDef, HOLD_POINTS, stageChecklist, stageWorks } from '../../lib/checklists'
import {
  canManageProject, constructionStageState, currentConstructionStage, currentPhase, inspectionMissing, isCheckpointDone, isQuality, milestoneAmount, openNcr,
  plannedVsActual, stageStartMissing, worksLocked, worksMissing,
} from '../../lib/rules'
import { cn, formatDate, formatINR, today } from '../../lib/utils'
import { projectService } from '../../services/projectService'
import type { Answer, ConstructionStageId, Project, ReportType } from '../../types'
import { AnswerChoice, Fact, FileInput, FileName, Missing, Section } from '../pm'
import { Badge, Button, Field } from '../ui'

const STATE_TONES: Record<string, string> = {
  'Not started': 'slate', 'In progress': 'teal', 'Inspection pending': 'amber', 'Rectification pending': 'red', Cleared: 'green', 'Milestone recommended': 'violet', Paid: 'green',
}

/** The stage-wise quality approval process from the document, with where this stage is in it. */
const APPROVAL_FLOW = ['Contractor completes construction activity', 'Contractor performs internal quality check', 'Contractor raises inspection request', 'KENNIX Quality Engineer / Technical Consultant conducts inspection', 'Does the work meet the approved quality standards?']

export function ConstructionTab({ project, readOnly }: { project: Project; readOnly: boolean }) {
  const { user } = useAuth()
  const { run } = useData()
  const [startedOn, setStartedOn] = useState(today())
  if (!user) return null
  const inCycle = currentPhase(project)?.id === 'construction'
  const current = currentConstructionStage(project)
  return <div id="pm-construction" className="scroll-mt-24 space-y-5">
    <Section title="Stage-wise quality approval process" description="Repeated after every stage of construction (stage 5 of the master flow); the Quality Engineer approves each stage level before the next one starts.">
      <div className="space-y-3 p-4">
        <ol className="flow-steps">{APPROVAL_FLOW.map((step, index) => <li key={step} className="flow-step">{index + 1}. {step}</li>)}</ol>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-xs text-green-900"><strong>Yes</strong> → Quality Clearance Issued (checkpoint 2) → Proceed to next stage</div>
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900"><strong>No</strong> → Non-Conformance Report (NCR) → Contractor rectification → Reinspection & clearance</div>
        </div>
      </div>
    </Section>

    {!project.construction.startedAt && <Section title="Construction start" description="After checkpoint 1 (construction commencement clearance), the contractor starts on site.">
      <div className="p-4">
        {!isCheckpointDone(project, 'cp1') ? <p className="text-xs text-slate-500">Construction opens after checkpoint 1.</p>
          : !readOnly && canManageProject(user, project) ? <div className="flex flex-wrap items-end gap-3">
            <Field label="Started on" required><input type="date" value={startedOn} onChange={event => setStartedOn(event.target.value)}/></Field>
            <Button onClick={() => run(() => projectService.startConstruction(project.journeyId, startedOn, user), 'Construction started')}><HardHat size={15}/> Record construction start</Button>
          </div> : <p className="text-xs text-slate-500">Ready for construction: the project manager records the start.</p>}
      </div>
    </Section>}
    {project.construction.startedAt && <p className="text-xs text-slate-600">Construction started on <strong>{formatDate(project.construction.startedAt, false)}</strong> by {project.handover.contractor} (recorded by {project.construction.startedBy}).</p>}

    <div className="space-y-3">{CONSTRUCTION_STAGES.map(stage => <StageCycle key={stage.id} project={project} stage={stage} current={inCycle && current?.id === stage.id} readOnly={readOnly}/>)}</div>

    <PlannedVsActual project={project}/>
    <ProgressReports project={project} readOnly={readOnly}/>
  </div>
}

function StageCycle({ project, stage, current, readOnly }: { project: Project; stage: ConstructionStageDef; current: boolean; readOnly: boolean }) {
  const { user } = useAuth()
  const { run } = useData()
  const [startedOn, setStartedOn] = useState(today())
  const [request, setRequest] = useState({ workCompletedOn: today(), internalQcBy: '', internalQcNotes: '', photos: '' })
  const [answers, setAnswers] = useState<Record<string, { answer?: Answer; comment?: string }>>({})
  const [result, setResult] = useState({ consultant: '', testReports: '', correctiveAction: '', dueOn: '' })
  const [rectification, setRectification] = useState({ notes: '', photos: '' })
  const [recommendNote, setRecommendNote] = useState('')
  const [payment, setPayment] = useState({ reference: '', paidAt: today() })
  const [expanded, setExpanded] = useState(current)
  // The stage the cycle moves on to opens by itself.
  useEffect(() => { if (current) setExpanded(true) }, [current])
  if (!user) return null
  const record = project.construction.stages[stage.id]
  const state = constructionStageState(project, stage.id)
  const pm = !readOnly && canManageProject(user, project)
  const qe = !readOnly && isQuality(user)
  const ncr = openNcr(project, stage.id)
  const pending = record?.inspections.find(item => !item.result)
  const checklist = stageChecklist(stage.id)
  const startMissing = stageStartMissing(project, stage.id)
  const amount = milestoneAmount(project, stage.id)
  const failed = checklist.some(item => answers[item.key]?.answer === 'No')
  const done = state === 'Milestone recommended' || state === 'Paid'
  const holdPoints = HOLD_POINTS.filter(point => point.stage === stage.id)
  const worksToDo = worksMissing(project, stage.id)

  return <section className={cn('cycle-card', current && 'current', done && 'done', state === 'Not started' && !current && 'locked')} aria-label={`Construction stage: ${stage.title}`}>
    <button type="button" className="phase-head" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
      <span className="phase-num">{CONSTRUCTION_STAGES.indexOf(stage) + 1}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">Stages 5–8 · {stage.percent}% milestone · {formatINR(amount)}</span>
        <strong className="mt-0.5 block text-sm text-slate-900">{stage.title}</strong>
      </span>
      <Badge tone={STATE_TONES[state]} className="shrink-0">{state}</Badge>
    </button>
    {expanded && <div className="space-y-4 border-t border-slate-100 px-4 pb-4 pt-3 sm:px-5">
      <dl className="grid gap-3 sm:grid-cols-4">
        <Fact label="Started" value={record?.startedAt ? `${formatDate(record.startedAt, false)} · ${record.startedBy}` : '—'}/>
        <Fact label="Quality clearance (CP2)" value={record?.cleared ? `${formatDate(record.cleared.at, false)} · ${record.cleared.by}` : '—'}/>
        <Fact label="Milestone recommended" value={record?.milestone.recommended ? `${record.milestone.recommended.reference} · ${formatDate(record.milestone.recommended.at, false)}` : '—'}/>
        <Fact label="Payment received" value={record?.milestone.received ? `${record.milestone.received.reference} · ${formatDate(record.milestone.received.at, false)}` : '—'}/>
      </dl>
      <p className="text-[11px] text-slate-500">The Quality Engineer’s checklist: the {stageWorks(stage.id).length} works below{holdPoints.length ? `, ${holdPoints.map(point => `HP${point.number} ${point.label}`).join(', ')}` : ''} and the 5 common checks.</p>

      {record?.startedAt && <WorksPanel key={`${stage.id}-${Object.keys(record.works ?? {}).length}`} project={project} stage={stage} editable={pm && !worksLocked(project, stage.id)}/>}

      {state === 'Not started' && (pm && current ? <div className="space-y-2">
        <Missing items={startMissing} title="Before this stage starts"/>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Started on" required><input type="date" value={startedOn} onChange={event => setStartedOn(event.target.value)}/></Field>
          <Button onClick={() => run(() => projectService.startStage(project.journeyId, stage.id, startedOn, user), `${stage.title} started`)}><Play size={15}/> Start {stage.title.toLowerCase()}</Button>
        </div>
      </div> : <p className="text-xs text-slate-500">{startMissing.length ? `Starts after: ${startMissing.join(' · ')}` : 'Ready to start.'}</p>)}

      {state === 'In progress' && (pm ? <div className="space-y-3 rounded-lg border border-slate-200 p-3">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"><FilePlus2 size={14}/> Work Inspection Request (WIR): the contractor finished and checked its own work (Level 1)</span>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Work completed on" required><input type="date" value={request.workCompletedOn} onChange={event => setRequest(current => ({ ...current, workCompletedOn: event.target.value }))}/></Field>
          <Field label="Contractor’s internal quality check done by" required><input value={request.internalQcBy} onChange={event => setRequest(current => ({ ...current, internalQcBy: event.target.value }))} placeholder="Contractor’s engineer"/></Field>
          <div className="sm:col-span-2"><Field label="What the contractor checked" required><textarea value={request.internalQcNotes} onChange={event => setRequest(current => ({ ...current, internalQcNotes: event.target.value }))}/></Field></div>
          <Field label="Photos of the completed work" required><FileInput label="Photos of the completed work" value={request.photos} onChange={names => setRequest(current => ({ ...current, photos: names }))}/></Field>
        </div>
        {worksToDo.length > 0 && <p className="text-[11px] text-amber-800">Record every work above as done first ({stageWorks(stage.id).length - worksToDo.length} of {stageWorks(stage.id).length} done).</p>}
        <Button disabled={worksToDo.length > 0} onClick={() => run(() => projectService.raiseInspection(project.journeyId, stage.id, request, user), 'Inspection requested')}><ClipboardCheck size={15}/> Raise inspection request</Button>
      </div> : <p className="text-xs text-slate-500">{stage.status}: the project manager raises the inspection request once the contractor finishes and checks the work.</p>)}

      {pending && <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
        <p className="text-xs text-amber-900"><strong>{pending.id}{pending.reinspectionOf ? ` · reinspection after ${pending.reinspectionOf}` : ''}</strong> · requested {formatDate(pending.requestedAt)} by {pending.requestedBy}. Work completed {formatDate(pending.workCompletedOn, false)}; internal check by {pending.internalQc.by}: {pending.internalQc.notes} · <FileName name={pending.photos}/></p>
        {qe ? <>
          <div className="rounded-lg border border-slate-200 bg-white px-3">{checklist.map(item => <div key={item.key} className="answer-row">
            <span className="text-xs text-slate-700">{item.label}{item.before && <span className="block text-[10px] text-slate-500">Inspection required before: {item.before}</span>}</span>
            <AnswerChoice name={`${stage.id}-${item.key}`} label={item.label} value={answers[item.key]?.answer ?? ''} onChange={value => setAnswers(current => ({ ...current, [item.key]: { ...current[item.key], answer: value } }))}/>
            {answers[item.key]?.answer === 'No' && <textarea className="input answer-note min-h-[56px]" aria-label={`${item.label}: what is wrong`} placeholder="Description / comments: what is wrong" value={answers[item.key]?.comment ?? ''} onChange={event => setAnswers(current => ({ ...current, [item.key]: { ...current[item.key], comment: event.target.value } }))}/>}
          </div>)}</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Technical consultant / third-party auditor (Level 3)" hint="Where specialised testing or a critical check needed one"><input value={result.consultant} onChange={event => setResult(current => ({ ...current, consultant: event.target.value }))}/></Field>
            <Field label="Test reports"><FileInput label="Test reports" value={result.testReports} onChange={names => setResult(current => ({ ...current, testReports: names }))}/></Field>
            {failed && <>
              <div className="sm:col-span-2"><Field label="Corrective action for the contractor (NCR)" required><textarea value={result.correctiveAction} onChange={event => setResult(current => ({ ...current, correctiveAction: event.target.value }))}/></Field></div>
              <Field label="Rectify by" required><input type="date" value={result.dueOn} onChange={event => setResult(current => ({ ...current, dueOn: event.target.value }))}/></Field>
            </>}
          </div>
          <Missing items={inspectionMissing(stage.id, answers, result)}/>
          <Button variant={failed ? 'danger' : 'primary'} onClick={async () => { if (await run(() => projectService.recordInspection(project.journeyId, stage.id, { answers, ...result }, user), failed ? 'Non-conformance report raised' : 'Quality clearance issued')) { setAnswers({}); setResult({ consultant: '', testReports: '', correctiveAction: '', dueOn: '' }) } }}>
            {failed ? <><Wrench size={15}/> Raise NCR</> : <><CheckCircle2 size={15}/> Issue quality clearance</>}
          </Button>
        </> : <p className="text-[11px] text-amber-800">Waiting for the Quality Engineer to inspect.</p>}
      </div>}

      {ncr && <div className="space-y-3 rounded-lg border border-red-200 bg-red-50/60 p-3">
        <p className="text-xs text-red-900"><strong>{ncr.id} · Non-Conformance Report</strong> raised {formatDate(ncr.raisedAt)} by {ncr.raisedBy}: {ncr.items.join('; ')}.</p>
        <p className="text-xs text-red-900">Corrective action: {ncr.correctiveAction} · rectify by <strong>{formatDate(ncr.dueOn, false)}</strong>{ncr.dueOn < today() && !ncr.rectified ? ' (overdue)' : ''}</p>
        {ncr.rectified ? <p className="text-xs text-slate-700">Rectified {formatDate(ncr.rectified.at)} by {ncr.rectified.by}: {ncr.rectified.notes} · <FileName name={ncr.rectified.photos}/>. Reinspection requested.</p>
          : pm ? <div className="grid gap-3 sm:grid-cols-[1fr_220px_auto] sm:items-end">
            <Field label="What the contractor rectified" required><input value={rectification.notes} onChange={event => setRectification(current => ({ ...current, notes: event.target.value }))}/></Field>
            <Field label="Photos after rectification" required><FileInput label="Photos after rectification" value={rectification.photos} onChange={names => setRectification(current => ({ ...current, photos: names }))}/></Field>
            <Button variant="secondary" onClick={() => run(() => projectService.rectifyNcr(project.journeyId, ncr.id, rectification, user), 'Rectification recorded; reinspection requested')}><Wrench size={15}/> Rectified</Button>
          </div> : <p className="text-[11px] text-red-800">Waiting for the contractor’s rectification.</p>}
      </div>}

      {state === 'Cleared' && (pm ? <div className="space-y-3 rounded-lg border border-violet-200 bg-violet-50/50 p-3">
        <span className="block text-xs font-semibold text-slate-700">Stage 7 · Milestone Payment Recommendation: {stage.percent}% of the contract value = {formatINR(amount)}, based on verified progress</span>
        <Field label="Note for Finance"><input value={recommendNote} onChange={event => setRecommendNote(event.target.value)} placeholder="As per the tri-party agreement"/></Field>
        <Button variant="secondary" onClick={() => run(() => projectService.recommendMilestone(project.journeyId, stage.id, recommendNote, user), 'Milestone payment recommended')}><BadgeIndianRupee size={15}/> Recommend milestone payment</Button>
      </div> : <p className="text-xs text-slate-500">Cleared: the project manager recommends the milestone payment.</p>)}

      {state === 'Milestone recommended' && (canManageProject(user, project) && !project.closed ? <div className="space-y-3 rounded-lg border border-slate-200 p-3">
        <span className="block text-xs font-semibold text-slate-700">Payment received by Finance & Accounts ({record!.milestone.recommended!.reference}, {formatINR(record!.milestone.recommended!.amount)})</span>
        <div className="grid gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-end">
          <Field label="Payment reference" required><input value={payment.reference} onChange={event => setPayment(current => ({ ...current, reference: event.target.value }))} placeholder="UTR or receipt number"/></Field>
          <Field label="Received on" required><input type="date" value={payment.paidAt} onChange={event => setPayment(current => ({ ...current, paidAt: event.target.value }))}/></Field>
          <Button variant="gold" onClick={() => run(() => projectService.recordMilestonePayment(project.journeyId, stage.id, payment, user), 'Milestone payment received')}><BadgeIndianRupee size={15}/> Record payment</Button>
        </div>
      </div> : <p className="text-xs text-slate-500">Milestone payment pending with Finance.</p>)}

      {record && record.inspections.some(item => item.result) && <div className="overflow-x-auto"><table className="mini-table min-w-[560px]">
        <thead><tr><th>Request</th><th>Inspected</th><th>Result</th><th>Remarks</th></tr></thead>
        <tbody>{record.inspections.filter(item => item.result).map(item => <tr key={item.id}>
          <td className="font-semibold">{item.id}{item.reinspectionOf && <span className="block text-[10px] font-normal text-slate-500">after {item.reinspectionOf}</span>}</td>
          <td>{formatDate(item.result!.at)}<span className="block text-[10px] text-slate-500">{item.result!.by}{item.result!.consultant ? ` · ${item.result!.consultant}` : ''}</span></td>
          <td><Badge tone={item.result!.outcome === 'Cleared' ? 'green' : 'red'}>{item.result!.outcome}</Badge></td>
          <td className="text-[11px]">{Object.entries(item.result!.answers).filter(([, value]) => value.answer === 'No').map(([key, value]) => `${checklist.find(entry => entry.key === key)?.label}: ${value.comment}`).join(' · ') || `All ${checklist.length} checks passed`}{item.result!.testReports && <> · <FileName name={item.result!.testReports}/></>}</td>
        </tr>)}</tbody>
      </table></div>}
    </div>}
  </section>
}

/**
 * The contractor's works for the stage (item 17): the project manager ticks each one with the date it was
 * done; the inspection request waits for all of them, and the Quality Engineer verifies them.
 */
function WorksPanel({ project, stage, editable }: { project: Project; stage: ConstructionStageDef; editable: boolean }) {
  const { user } = useAuth()
  const { run } = useData()
  const [draft, setDraft] = useState<Record<string, string>>({})
  if (!user) return null
  const items = stageWorks(stage.id)
  const saved = project.construction.stages[stage.id]?.works ?? {}
  const valueOf = (key: string) => (key in draft ? draft[key] : saved[key]?.doneOn ?? '')
  const changed = Object.keys(draft).filter(key => draft[key] !== (saved[key]?.doneOn ?? ''))
  const doneCount = items.filter(item => valueOf(item.key)).length
  const record = project.construction.stages[stage.id]
  // Stages inspected before the works were recorded (CRM corrections, December 2026) have none.
  if (!Object.keys(saved).length && record?.inspections.length) return <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-500">
    <ListChecks size={13} className="mr-1 inline"/> The contractor’s works weren’t itemised for this stage: its inspection was requested before works were recorded.
  </p>
  return <div className="space-y-2 rounded-lg border border-slate-200 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"><ListChecks size={14}/> Works done by the contractor</span>
      <Badge tone={doneCount === items.length ? 'green' : 'slate'}>{Object.keys(saved).length} of {items.length} done</Badge>
    </div>
    <ul className="space-y-1.5">{items.map(item => {
      const value = valueOf(item.key)
      const entry = saved[item.key]
      return <li key={item.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-slate-50 px-2.5 py-1.5">
        <label className="flex min-w-0 flex-1 items-start gap-2 text-xs text-slate-700">
          <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-teal-600" checked={!!value} disabled={!editable} onChange={event => setDraft(current => ({ ...current, [item.key]: event.target.checked ? entry?.doneOn ?? today() : '' }))}/>
          <span className="min-w-0">{item.label}</span>
        </label>
        {value && (editable
          ? <input type="date" className="input w-auto! py-1! text-xs!" aria-label={`${item.label}: done on`} value={value} min={record?.startedAt?.slice(0, 10)} max={today()} onChange={event => setDraft(current => ({ ...current, [item.key]: event.target.value }))}/>
          : entry && <span className="text-[10px] text-slate-500">{formatDate(entry.doneOn, false)} · {entry.by}</span>)}
      </li>
    })}</ul>
    {editable && <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="secondary" disabled={!changed.length} onClick={async () => { if (await run(() => projectService.recordWorks(project.journeyId, stage.id, Object.fromEntries(changed.map(key => [key, draft[key]])), user), 'Works saved')) setDraft({}) }}><ListChecks size={14}/> Save works done</Button>
      {changed.length > 0 && <span className="text-[11px] text-slate-500">{changed.length} change{changed.length === 1 ? '' : 's'} not saved</span>}
    </div>}
  </div>
}

/** Planned vs Actual Progress Tracker (stage 6A). */
function PlannedVsActual({ project }: { project: Project }) {
  const rows = plannedVsActual(project)
  return <Section title="Planned vs Actual Progress Tracker" description="Baseline Construction Schedule (stage 3A) against the actual start and quality clearance">
    {!project.steps.s3a?.completedAt ? <p className="p-4 text-xs text-slate-500">The baseline schedule is approved at stage 3A.</p> : <div className="overflow-x-auto p-4"><table className="mini-table min-w-[640px]">
      <thead><tr><th>Stage</th><th>Planned</th><th>Actual</th><th>Status</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.stage.id}>
        <td className="font-semibold text-slate-800">{row.stage.title}</td>
        <td>{formatDate(row.plannedStart, false)} – {formatDate(row.plannedFinish, false)}</td>
        <td>{row.actualStart ? `${formatDate(row.actualStart, false)} – ${row.actualFinish ? formatDate(row.actualFinish, false) : 'in progress'}` : '—'}</td>
        <td><Badge tone={row.delay && row.delay > 0 ? (row.delay > 14 ? 'red' : 'amber') : row.delay !== null && row.delay < 0 ? 'green' : 'slate'}>{row.state}</Badge></td>
      </tr>)}</tbody>
    </table></div>}
  </Section>
}

/** Daily, Weekly and Monthly Progress Reports (stage 6A), shared with the customer where marked (6D). */
function ProgressReports({ project, readOnly }: { project: Project; readOnly: boolean }) {
  const { user } = useAuth()
  const { run } = useData()
  const current = currentConstructionStage(project)
  const [form, setForm] = useState({ type: 'DPR' as ReportType, date: today(), stage: (current?.id ?? '') as ConstructionStageId | '', workDone: '', manpower: '', issues: '', photos: '', sharedWithCustomer: false })
  if (!user) return null
  const canAdd = !readOnly && canManageProject(user, project) && !!project.construction.startedAt && !project.steps.s13?.completedAt
  return <Section title="Progress reports" description="Daily (DPR), Weekly (WPR) and Monthly (MPR) Progress Reports">
    <div className="space-y-3 p-4">
      {project.reports.length === 0 ? <p className="text-xs text-slate-500">No reports yet.</p> : <div className="overflow-x-auto"><table className="mini-table min-w-[640px]">
        <thead><tr><th>Report</th><th>Date</th><th>Stage</th><th>Work done</th><th>Manpower</th><th>Customer</th></tr></thead>
        <tbody>{project.reports.slice(0, 12).map(report => <tr key={report.id}>
          <td className="font-semibold">{report.id}</td><td>{formatDate(report.date, false)}</td><td>{CONSTRUCTION_STAGES.find(stage => stage.id === report.stage)?.title ?? '—'}</td>
          <td>{report.workDone}{report.issues && <span className="block text-[10px] text-red-700">{report.issues}</span>}</td><td>{report.manpower}</td><td>{report.sharedWithCustomer ? <Badge tone="teal">Shared</Badge> : '—'}</td>
        </tr>)}</tbody>
      </table>{project.reports.length > 12 && <p className="mt-2 text-[11px] text-slate-500">Showing the latest 12 of {project.reports.length}.</p>}</div>}
      {canAdd && <div className="space-y-3 rounded-lg border border-slate-200 p-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Report"><select value={form.type} onChange={event => setForm(value => ({ ...value, type: event.target.value as ReportType }))}><option value="DPR">Daily (DPR)</option><option value="WPR">Weekly (WPR)</option><option value="MPR">Monthly (MPR)</option></select></Field>
          <Field label="Date" required><input type="date" value={form.date} onChange={event => setForm(value => ({ ...value, date: event.target.value }))}/></Field>
          <Field label="Stage"><select value={form.stage} onChange={event => setForm(value => ({ ...value, stage: event.target.value as ConstructionStageId | '' }))}><option value="">—</option>{CONSTRUCTION_STAGES.map(stage => <option key={stage.id} value={stage.id}>{stage.title}</option>)}</select></Field>
          <Field label="Manpower on site" required><input inputMode="numeric" value={form.manpower} onChange={event => setForm(value => ({ ...value, manpower: event.target.value }))}/></Field>
          <div className="sm:col-span-2"><Field label="Work done" required><textarea value={form.workDone} onChange={event => setForm(value => ({ ...value, workDone: event.target.value }))}/></Field></div>
          <div className="sm:col-span-2"><Field label="Issues / hold-ups"><textarea value={form.issues} onChange={event => setForm(value => ({ ...value, issues: event.target.value }))}/></Field></div>
          <Field label="Photos"><FileInput label="Report photos" value={form.photos} onChange={names => setForm(value => ({ ...value, photos: names }))}/></Field>
          <label className="checkbox-row self-end"><input type="checkbox" checked={form.sharedWithCustomer} onChange={event => setForm(value => ({ ...value, sharedWithCustomer: event.target.checked }))}/><span className="text-xs">Shared with the customer</span></label>
        </div>
        <Button size="sm" variant="secondary" onClick={async () => { if (await run(() => projectService.addReport(project.journeyId, { ...form, manpower: form.manpower === '' ? Number.NaN : Number(form.manpower) }, user), 'Report added')) setForm(value => ({ ...value, workDone: '', issues: '', photos: '', manpower: '' })) }}>Add report</Button>
      </div>}
    </div>
  </Section>
}
