import { CheckCircle2, MessageSquarePlus, Plus } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { useData } from '../../contexts/DataContext'
import { CONSTRUCTION_STAGES, HANDOVER_KIT, QUALITY_LEVELS } from '../../lib/checklists'
import { canManageProject, changesOpen, documentRegister, initialPaid, isQuality, isStepDone, nextPayment, paidPercent, registersOpen } from '../../lib/rules'
import { cn, formatDate, formatINR, parseAmount, today } from '../../lib/utils'
import { projectService } from '../../services/projectService'
import type { ChangeRequest, CommunicationMode, ConstructionStageId, Priority, Project } from '../../types'
import { parseFiles } from '../../lib/files'
import { Fact, FileInput, FileName, Section } from '../pm'
import { Badge, Button, Field } from '../ui'
import { SnagPanel } from './Panels'

const PRIORITIES: Priority[] = ['Low', 'Medium', 'High']
const MODES: CommunicationMode[] = ['Call', 'WhatsApp', 'Email', 'Site visit', 'Meeting']
const stageName = (id: ConstructionStageId | '') => CONSTRUCTION_STAGES.find(stage => stage.id === id)?.title ?? '—'

// --- Quality (6B, NCRs, snags) ----------------------------------------------------------------

export function QualityTab({ project, readOnly }: { project: Project; readOnly: boolean }) {
  return <div className="space-y-5">
    <Section title="Three-level quality control system" description="Who checks what on every KENNIX project">
      <div className="overflow-x-auto p-4"><table className="mini-table min-w-[560px]"><thead><tr><th>Level</th><th>Responsible party</th><th>Responsibility</th></tr></thead>
        <tbody>{QUALITY_LEVELS.map(level => <tr key={level.level}><td className="font-semibold">{level.level}</td><td>{level.party}{level.level === 'Level 3' && project.steps.s3b?.data.consultant ? <span className="block text-[10px] text-slate-500">{project.steps.s3b.data.consultant}</span> : null}{level.level === 'Level 2' && project.steps.s3b?.data.qualityEngineer ? <span className="block text-[10px] text-slate-500">{project.steps.s3b.data.qualityEngineer}</span> : null}</td><td>{level.responsibility}</td></tr>)}</tbody>
      </table></div>
    </Section>
    <Materials project={project} readOnly={readOnly}/>
    <Tests project={project} readOnly={readOnly}/>
    <Safety project={project} readOnly={readOnly}/>
    <Section id="pm-ncrs" title="Non-Conformance Reports & Corrective Action Tracker" description="Raised by the Quality Engineer when a stage fails inspection">
      {project.ncrs.length === 0 ? <p className="p-4 text-xs text-slate-500">No non-conformance reports.</p> : <div className="overflow-x-auto p-4"><table className="mini-table min-w-[720px]">
        <thead><tr><th>NCR</th><th>Stage</th><th>Failed</th><th>Corrective action</th><th>Status</th></tr></thead>
        <tbody>{project.ncrs.map(ncr => <tr key={ncr.id}>
          <td className="font-semibold">{ncr.id}<span className="block text-[10px] font-normal text-slate-500">{ncr.inspectionId} · {formatDate(ncr.raisedAt, false)}</span></td>
          <td>{stageName(ncr.stage)}</td><td>{ncr.items.join('; ')}</td>
          <td>{ncr.correctiveAction}<span className="block text-[10px] text-slate-500">by {formatDate(ncr.dueOn, false)}{ncr.rectified ? ` · rectified ${formatDate(ncr.rectified.at, false)}: ${ncr.rectified.notes}` : ''}</span></td>
          <td><Badge tone={ncr.closed ? 'green' : ncr.rectified ? 'amber' : 'red'}>{ncr.closed ? 'Closed' : ncr.rectified ? 'Awaiting reinspection' : 'Open'}</Badge></td>
        </tr>)}</tbody>
      </table></div>}
    </Section>
    <Section title="Snag List & Rectification Tracker" description="Stage 10 and the customer walkthrough"><div className="p-4"><SnagPanel project={project} readOnly={readOnly}/></div></Section>
  </div>
}

function Materials({ project, readOnly }: { project: Project; readOnly: boolean }) {
  const { user } = useAuth()
  const { run } = useData()
  const [form, setForm] = useState({ material: '', specification: '', quantity: '', supplier: '', deliveredOn: today() })
  const [notes, setNotes] = useState<Record<string, string>>({})
  if (!user) return null
  const open = !readOnly && registersOpen(project)
  return <Section title="Material Inspection Requests & Material Approval Register" description="Stage 6B: the project manager raises a request for each delivery; the Quality Engineer approves or rejects it">
    <div className="space-y-3 p-4">
      {project.materials.length === 0 ? <p className="text-xs text-slate-500">No material inspection requests.</p> : <div className="overflow-x-auto"><table className="mini-table min-w-[720px]">
        <thead><tr><th>MIR</th><th>Material</th><th>Quantity · supplier</th><th>Delivered</th><th>Decision</th><th/></tr></thead>
        <tbody>{project.materials.map(item => <tr key={item.id}>
          <td className="font-semibold">{item.id}</td><td>{item.material}<span className="block text-[10px] text-slate-500">{item.specification}</span></td><td>{item.quantity} · {item.supplier}</td><td>{formatDate(item.deliveredOn, false)}</td>
          <td>{item.decision ? <><Badge tone={item.decision.status === 'Approved' ? 'green' : 'red'}>{item.decision.status}</Badge><span className="block text-[10px] text-slate-500">{item.decision.by}{item.decision.note ? ` · ${item.decision.note}` : ''}</span></> : <Badge tone="amber">Pending</Badge>}</td>
          <td className="min-w-[180px]">{!item.decision && !readOnly && isQuality(user) && <div className="space-y-1">
            <input className="input" aria-label={`${item.id} note`} placeholder="Note (needed to reject)" value={notes[item.id] ?? ''} onChange={event => setNotes(current => ({ ...current, [item.id]: event.target.value }))}/>
            <div className="flex gap-1"><Button size="sm" onClick={() => run(() => projectService.decideMaterial(project.journeyId, item.id, { status: 'Approved', note: notes[item.id] ?? '', testReport: '' }, user), `${item.id} approved`)}>Approve</Button><Button size="sm" variant="secondary" onClick={() => run(() => projectService.decideMaterial(project.journeyId, item.id, { status: 'Rejected', note: notes[item.id] ?? '', testReport: '' }, user), `${item.id} rejected`)}>Reject</Button></div>
          </div>}</td>
        </tr>)}</tbody>
      </table></div>}
      {open && canManageProject(user, project) && <div className="space-y-3 rounded-lg border border-slate-200 p-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Material" required><input value={form.material} onChange={event => setForm(value => ({ ...value, material: event.target.value }))}/></Field>
          <Field label="Specification / brand" required><input value={form.specification} onChange={event => setForm(value => ({ ...value, specification: event.target.value }))}/></Field>
          <Field label="Quantity" required><input value={form.quantity} onChange={event => setForm(value => ({ ...value, quantity: event.target.value }))}/></Field>
          <Field label="Supplier" required><input value={form.supplier} onChange={event => setForm(value => ({ ...value, supplier: event.target.value }))}/></Field>
          <Field label="Delivered on" required><input type="date" value={form.deliveredOn} onChange={event => setForm(value => ({ ...value, deliveredOn: event.target.value }))}/></Field>
        </div>
        <Button size="sm" variant="secondary" onClick={async () => { if (await run(() => projectService.raiseMaterial(project.journeyId, form, user), 'Material inspection requested')) setForm(value => ({ ...value, material: '', specification: '', quantity: '', supplier: '' })) }}><Plus size={14}/> Raise MIR</Button>
      </div>}
    </div>
  </Section>
}

function Tests({ project, readOnly }: { project: Project; readOnly: boolean }) {
  const { user } = useAuth()
  const { run } = useData()
  const [form, setForm] = useState({ test: '', stage: '' as ConstructionStageId | '', sampledOn: today(), lab: project.steps.s3b?.data.lab ?? '', result: 'Pass' as 'Pass' | 'Fail', report: '', notes: '' })
  if (!user) return null
  const canAdd = !readOnly && registersOpen(project) && (isQuality(user) || canManageProject(user, project))
  return <Section title="Quality Test Report Register" description="Material and construction tests (cube, steel, pressure, ponding, electrical)">
    <div className="space-y-3 p-4">
      {project.tests.length === 0 ? <p className="text-xs text-slate-500">No test reports.</p> : <div className="overflow-x-auto"><table className="mini-table min-w-[640px]">
        <thead><tr><th>ID</th><th>Test</th><th>Stage</th><th>Sampled · lab</th><th>Result</th><th>Report</th></tr></thead>
        <tbody>{project.tests.map(test => <tr key={test.id}><td className="font-semibold">{test.id}</td><td>{test.test}{test.notes && <span className="block text-[10px] text-slate-500">{test.notes}</span>}</td><td>{stageName(test.stage)}</td><td>{formatDate(test.sampledOn, false)} · {test.lab}</td><td><Badge tone={test.result === 'Pass' ? 'green' : 'red'}>{test.result}</Badge></td><td><FileName name={test.report}/></td></tr>)}</tbody>
      </table></div>}
      {canAdd && <div className="space-y-3 rounded-lg border border-slate-200 p-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Test" required><input value={form.test} onChange={event => setForm(value => ({ ...value, test: event.target.value }))} placeholder="e.g. 28-day cube test"/></Field>
          <Field label="Stage"><select value={form.stage} onChange={event => setForm(value => ({ ...value, stage: event.target.value as ConstructionStageId | '' }))}><option value="">—</option>{CONSTRUCTION_STAGES.map(stage => <option key={stage.id} value={stage.id}>{stage.title}</option>)}</select></Field>
          <Field label="Sampled on" required><input type="date" value={form.sampledOn} onChange={event => setForm(value => ({ ...value, sampledOn: event.target.value }))}/></Field>
          <Field label="Laboratory" required><input value={form.lab} onChange={event => setForm(value => ({ ...value, lab: event.target.value }))}/></Field>
          <Field label="Result" required><select value={form.result} onChange={event => setForm(value => ({ ...value, result: event.target.value as 'Pass' | 'Fail' }))}><option>Pass</option><option>Fail</option></select></Field>
          <Field label="Test report" required><FileInput label="Test report" value={form.report} onChange={names => setForm(value => ({ ...value, report: names }))}/></Field>
          <div className="sm:col-span-2"><Field label="Notes (needed for a fail)"><input value={form.notes} onChange={event => setForm(value => ({ ...value, notes: event.target.value }))}/></Field></div>
        </div>
        <Button size="sm" variant="secondary" onClick={async () => { if (await run(() => projectService.addTest(project.journeyId, form, user), 'Test report added')) setForm(value => ({ ...value, test: '', report: '', notes: '' })) }}><Plus size={14}/> Add test report</Button>
      </div>}
    </div>
  </Section>
}

function Safety({ project, readOnly }: { project: Project; readOnly: boolean }) {
  const { user } = useAuth()
  const { run } = useData()
  const [form, setForm] = useState({ observation: '', severity: 'Medium' as Priority, raisedOn: today() })
  const [actions, setActions] = useState<Record<string, string>>({})
  if (!user) return null
  const team = !readOnly && (isQuality(user) || canManageProject(user, project))
  return <Section id="pm-safety" title="Site Safety Observation Register" description="Open high-severity observations hold checkpoint 1">
    <div className="space-y-3 p-4">
      {project.safety.length === 0 ? <p className="text-xs text-slate-500">No safety observations.</p> : <div className="overflow-x-auto"><table className="mini-table min-w-[640px]">
        <thead><tr><th>ID</th><th>Observation</th><th>Severity</th><th>Status</th><th/></tr></thead>
        <tbody>{project.safety.map(item => <tr key={item.id}>
          <td className="font-semibold">{item.id}<span className="block text-[10px] font-normal text-slate-500">{formatDate(item.raisedOn, false)} · {item.raisedBy}</span></td><td>{item.observation}{item.closed && <span className="block text-[10px] text-green-700">{item.closed.action}</span>}</td>
          <td><Badge tone={item.severity === 'High' ? 'red' : item.severity === 'Medium' ? 'amber' : 'slate'}>{item.severity}</Badge></td><td><Badge tone={item.closed ? 'green' : 'orange'}>{item.closed ? 'Closed' : 'Open'}</Badge></td>
          <td className="min-w-[200px]">{!item.closed && team && <div className="flex gap-1"><input className="input" aria-label={`${item.id} action`} placeholder="Action taken" value={actions[item.id] ?? ''} onChange={event => setActions(current => ({ ...current, [item.id]: event.target.value }))}/><Button size="sm" variant="secondary" onClick={() => run(() => projectService.closeSafety(project.journeyId, item.id, actions[item.id] ?? '', user), `${item.id} closed`)}>Close</Button></div>}</td>
        </tr>)}</tbody>
      </table></div>}
      {team && registersOpen(project) && <div className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-[1fr_140px_160px_auto] sm:items-end">
        <Field label="Observation" required><input value={form.observation} onChange={event => setForm(value => ({ ...value, observation: event.target.value }))}/></Field>
        <Field label="Severity"><select value={form.severity} onChange={event => setForm(value => ({ ...value, severity: event.target.value as Priority }))}>{PRIORITIES.map(item => <option key={item}>{item}</option>)}</select></Field>
        <Field label="Observed on"><input type="date" value={form.raisedOn} onChange={event => setForm(value => ({ ...value, raisedOn: event.target.value }))}/></Field>
        <Button size="sm" variant="secondary" onClick={async () => { if (await run(() => projectService.addSafety(project.journeyId, form, user), 'Safety observation recorded')) setForm(value => ({ ...value, observation: '' })) }}><Plus size={14}/> Record</Button>
      </div>}
    </div>
  </Section>
}

// --- Payments (6C): percentages and Finance's confirmation, no amounts --------------------------

/**
 * Stage 6C as the team sees it (CRM corrections 2, item 18): the payment schedule in percentages and whether
 * Finance has confirmed each payment. Amounts are only for Finance, the customer and the super admin.
 */
export function MoneyTab({ project }: { project: Project }) {
  const upcoming = nextPayment(project)
  const accepted = isStepDone(project, 's11')
  return <div className="space-y-5">
    <Section title="Payments" description="Stage 6C: the customer’s payment schedule. Finance collects and confirms every payment; amounts are with Finance.">
      <dl className="grid gap-4 p-4 sm:grid-cols-3">
        <Fact label="Confirmed by Finance" value={`${paidPercent(project)}% of the contract`}/>
        <Fact label="Next payment" value={upcoming ? `${upcoming.title} · ${upcoming.percent}%` : 'None: fully paid'}/>
        <Fact label="Status" value={upcoming ? upcoming.status : project.noc ? `No dues · NOC ${project.noc.number}` : 'Fully settled'}/>
      </dl>
    </Section>
    <Section title="Payment schedule" description="20% before the handover, 75% in construction milestones (requested when each stage is cleared), 5% and the approved variations at the final settlement">
      <div className="overflow-x-auto p-4"><table className="mini-table min-w-[560px]">
        <thead><tr><th>Payment</th><th>Share</th><th>Requested</th><th>Finance</th></tr></thead>
        <tbody>
          <tr><td className="font-semibold">Initial payment (Architecture stage 12, token included)</td><td>20%</td><td>Before the handover</td><td>{initialPaid(project) ? <Badge tone="green">Confirmed</Badge> : <Badge tone="amber">With Finance</Badge>}</td></tr>
          {CONSTRUCTION_STAGES.map(stage => {
            const milestone = project.construction.stages[stage.id]?.milestone
            return <tr key={stage.id}>
              <td className="font-semibold">{stage.title}</td><td>{stage.percent}%</td>
              <td>{milestone?.recommended ? formatDate(milestone.recommended.at, false) : '—'}</td>
              <td>{milestone?.received ? <Badge tone="green">Confirmed · {formatDate(milestone.received.at, false)}</Badge> : milestone?.recommended ? <Badge tone="amber">With Finance</Badge> : <span className="text-slate-400">When cleared</span>}</td>
            </tr>
          })}
          <tr><td className="font-semibold">Final settlement (plus approved variations)</td><td>5%</td><td>{accepted ? formatDate(project.steps.s11!.completedAt!, false) : '—'}</td><td>{isStepDone(project, 's12a') ? <Badge tone="green">Confirmed</Badge> : accepted ? <Badge tone="amber">With Finance</Badge> : <span className="text-slate-400">After acceptance</span>}</td></tr>
        </tbody>
      </table></div>
    </Section>
  </div>
}

// --- Customer & changes (6D, 8) ------------------------------------------------------------------

export function ChangesTab({ project, readOnly }: { project: Project; readOnly: boolean }) {
  return <div className="space-y-5">
    <Communications project={project} readOnly={readOnly}/>
    <Changes project={project} readOnly={readOnly}/>
    <Escalations project={project} readOnly={readOnly}/>
    <Risks project={project} readOnly={readOnly}/>
  </div>
}

function Communications({ project, readOnly }: { project: Project; readOnly: boolean }) {
  const { user } = useAuth()
  const { run } = useData()
  const [form, setForm] = useState({ at: today(), mode: 'Call' as CommunicationMode, summary: '' })
  if (!user) return null
  const entries = [...project.communications].sort((a, b) => b.at.localeCompare(a.at))
  return <Section title="Customer Communication Tracker" description={`Stage 6D · agreed at the kickoff: ${project.steps.s2?.data.customerUpdates ?? 'not yet'}`}>
    <div className="space-y-3 p-4">
      {entries.length === 0 ? <p className="text-xs text-slate-500">No entries.</p> : <div className="timeline">{entries.map(entry => <div key={entry.id} className="timeline-item"><div className="flex flex-wrap items-center gap-2 text-[11px]"><Badge tone="teal">{entry.mode}</Badge><span className="text-slate-400">{formatDate(entry.at)} · {entry.by}</span></div><p className="mt-1 text-sm text-slate-700">{entry.summary}</p></div>)}</div>}
      {!readOnly && canManageProject(user, project) && <div className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-[150px_140px_1fr_auto] sm:items-end">
        <Field label="Date" required><input type="date" value={form.at} onChange={event => setForm(value => ({ ...value, at: event.target.value }))}/></Field>
        <Field label="How"><select value={form.mode} onChange={event => setForm(value => ({ ...value, mode: event.target.value as CommunicationMode }))}>{MODES.map(mode => <option key={mode}>{mode}</option>)}</select></Field>
        <Field label="What was discussed" required><input value={form.summary} onChange={event => setForm(value => ({ ...value, summary: event.target.value }))}/></Field>
        <Button size="sm" variant="secondary" onClick={async () => { if (await run(() => projectService.addCommunication(project.journeyId, form, user), 'Communication recorded')) setForm(value => ({ ...value, summary: '' })) }}><MessageSquarePlus size={14}/> Add</Button>
      </div>}
    </div>
  </Section>
}

function Changes({ project, readOnly }: { project: Project; readOnly: boolean }) {
  const { user } = useAuth()
  const { run } = useData()
  const [form, setForm] = useState({ type: 'Design change request' as ChangeRequest['type'], requestedBy: 'Customer' as ChangeRequest['requestedBy'], description: '', reason: '', costImpact: '0', timeImpactDays: '0' })
  const [approval, setApproval] = useState<Record<string, string>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
  if (!user) return null
  const manage = !readOnly && canManageProject(user, project)
  return <Section id="pm-changes" title="Change management" description="Stage 8: Design Change Requests and Additional Work / Variation Orders. The customer agrees first, then the Head decides; an approved cost is added to the contract value.">
    <div className="space-y-3 p-4">
      {project.changes.length === 0 ? <p className="text-xs text-slate-500">No change requests.</p> : <div className="overflow-x-auto"><table className="mini-table min-w-[760px]">
        <thead><tr><th>ID</th><th>Change</th><th>Impact</th><th>Customer</th><th>Decision</th><th/></tr></thead>
        <tbody>{project.changes.map(change => <tr key={change.id}>
          <td className="font-semibold">{change.id}<span className="block text-[10px] font-normal text-slate-500">{change.type}</span></td>
          <td>{change.description}<span className="block text-[10px] text-slate-500">Requested by {change.requestedBy} · {change.reason} · {formatDate(change.raisedOn, false)}</span></td>
          <td>{formatINR(change.costImpact)} · {change.timeImpactDays} days</td>
          <td>{change.customerApproval ? <Badge tone="green">Approved {formatDate(change.customerApproval.at, false)}</Badge> : change.decision ? '—' : <Badge tone="violet">Awaiting</Badge>}</td>
          <td>{change.decision ? <><Badge tone={change.decision.status === 'Approved' ? 'green' : 'red'}>{change.decision.status}</Badge><span className="block text-[10px] text-slate-500">{change.decision.by}{change.decision.note ? ` · ${change.decision.note}` : ''}</span></> : <Badge tone="amber">Open</Badge>}</td>
          <td className="min-w-[200px]">{!change.decision && !readOnly && <div className="space-y-1">
            {manage && !change.customerApproval && <div className="flex gap-1"><input className="input" type="date" aria-label={`${change.id} customer approved on`} value={approval[change.id] ?? today()} onChange={event => setApproval(current => ({ ...current, [change.id]: event.target.value }))}/><Button size="sm" variant="secondary" onClick={() => run(() => projectService.recordChangeApproval(project.journeyId, change.id, { at: approval[change.id] ?? today(), mode: 'WhatsApp' }, user), 'Customer approval recorded')}>Customer approved</Button></div>}
            {user.role === 'head' && <><input className="input" aria-label={`${change.id} decision note`} placeholder="Note (needed to reject)" value={notes[change.id] ?? ''} onChange={event => setNotes(current => ({ ...current, [change.id]: event.target.value }))}/>
              <div className="flex gap-1"><Button size="sm" onClick={() => run(() => projectService.decideChange(project.journeyId, change.id, { status: 'Approved', note: notes[change.id] ?? '' }, user), `${change.id} approved`)}>Approve</Button><Button size="sm" variant="secondary" onClick={() => run(() => projectService.decideChange(project.journeyId, change.id, { status: 'Rejected', note: notes[change.id] ?? '' }, user), `${change.id} rejected`)}>Reject</Button></div></>}
          </div>}</td>
        </tr>)}</tbody>
      </table></div>}
      {manage && changesOpen(project) && <div className="space-y-3 rounded-lg border border-slate-200 p-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Form"><select value={form.type} onChange={event => setForm(value => ({ ...value, type: event.target.value as ChangeRequest['type'] }))}><option>Design change request</option><option>Additional work / variation order</option></select></Field>
          <Field label="Requested by"><select value={form.requestedBy} onChange={event => setForm(value => ({ ...value, requestedBy: event.target.value as ChangeRequest['requestedBy'] }))}>{(['Customer', 'Architect', 'Contractor', 'KENNIX'] as const).map(item => <option key={item}>{item}</option>)}</select></Field>
          <Field label="Reason" required><input value={form.reason} onChange={event => setForm(value => ({ ...value, reason: event.target.value }))}/></Field>
          <div className="sm:col-span-2 lg:col-span-3"><Field label="Description" required><textarea value={form.description} onChange={event => setForm(value => ({ ...value, description: event.target.value }))}/></Field></div>
          <Field label="Cost impact (₹)" hint={parseAmount(form.costImpact) ? formatINR(parseAmount(form.costImpact)) : 'Required for a variation order'}><input inputMode="numeric" value={form.costImpact} onChange={event => setForm(value => ({ ...value, costImpact: event.target.value }))}/></Field>
          <Field label="Time impact (days)"><input inputMode="numeric" value={form.timeImpactDays} onChange={event => setForm(value => ({ ...value, timeImpactDays: event.target.value }))}/></Field>
        </div>
        <Button size="sm" variant="secondary" onClick={async () => { if (await run(() => projectService.raiseChange(project.journeyId, { ...form, costImpact: parseAmount(form.costImpact), timeImpactDays: Number(form.timeImpactDays) }, user), 'Change raised')) setForm(value => ({ ...value, description: '', reason: '', costImpact: '0', timeImpactDays: '0' })) }}><Plus size={14}/> Raise change</Button>
      </div>}
    </div>
  </Section>
}

function Escalations({ project, readOnly }: { project: Project; readOnly: boolean }) {
  const { user } = useAuth()
  const { run } = useData()
  const [form, setForm] = useState({ raisedOn: today(), raisedBy: `${project.customer.name} (customer)`, issue: '', priority: 'Medium' as Priority })
  const [resolutions, setResolutions] = useState<Record<string, string>>({})
  if (!user) return null
  const manage = !readOnly && canManageProject(user, project)
  return <Section id="pm-escalations" title="Customer Escalation Tracker" description="Stage 8: open escalations hold checkpoint 4">
    <div className="space-y-3 p-4">
      {project.escalations.length === 0 ? <p className="text-xs text-slate-500">No escalations.</p> : <div className="overflow-x-auto"><table className="mini-table min-w-[640px]">
        <thead><tr><th>ID</th><th>Issue</th><th>Priority</th><th>Status</th><th/></tr></thead>
        <tbody>{project.escalations.map(item => <tr key={item.id}>
          <td className="font-semibold">{item.id}<span className="block text-[10px] font-normal text-slate-500">{formatDate(item.raisedOn, false)}</span></td>
          <td>{item.issue}<span className="block text-[10px] text-slate-500">From {item.raisedBy}</span>{item.resolved && <span className="block text-[10px] text-green-700">{item.resolved.resolution}</span>}</td>
          <td><Badge tone={item.priority === 'High' ? 'red' : item.priority === 'Medium' ? 'amber' : 'slate'}>{item.priority}</Badge></td>
          <td><Badge tone={item.resolved ? 'green' : 'red'}>{item.resolved ? 'Resolved' : 'Open'}</Badge></td>
          <td className="min-w-[220px]">{!item.resolved && manage && <div className="flex gap-1"><input className="input" aria-label={`${item.id} resolution`} placeholder="Resolution" value={resolutions[item.id] ?? ''} onChange={event => setResolutions(current => ({ ...current, [item.id]: event.target.value }))}/><Button size="sm" variant="secondary" onClick={() => run(() => projectService.resolveEscalation(project.journeyId, item.id, resolutions[item.id] ?? '', user), `${item.id} resolved`)}>Resolve</Button></div>}</td>
        </tr>)}</tbody>
      </table></div>}
      {manage && <div className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-[150px_200px_1fr_120px_auto] lg:items-end">
        <Field label="Raised on"><input type="date" value={form.raisedOn} onChange={event => setForm(value => ({ ...value, raisedOn: event.target.value }))}/></Field>
        <Field label="Raised by" required><input value={form.raisedBy} onChange={event => setForm(value => ({ ...value, raisedBy: event.target.value }))}/></Field>
        <Field label="Issue" required><input value={form.issue} onChange={event => setForm(value => ({ ...value, issue: event.target.value }))}/></Field>
        <Field label="Priority"><select value={form.priority} onChange={event => setForm(value => ({ ...value, priority: event.target.value as Priority }))}>{PRIORITIES.map(item => <option key={item}>{item}</option>)}</select></Field>
        <Button size="sm" variant="secondary" onClick={async () => { if (await run(() => projectService.raiseEscalation(project.journeyId, form, user), 'Escalation recorded')) setForm(value => ({ ...value, issue: '' })) }}><Plus size={14}/> Record</Button>
      </div>}
    </div>
  </Section>
}

/** The Project Risk Register. Stage 3A needs at least one risk, so the stage shows it inline (``embedded``). */
export function Risks({ project, readOnly, embedded = false }: { project: Project; readOnly: boolean; embedded?: boolean }) {
  const { user } = useAuth()
  const { run } = useData()
  const [form, setForm] = useState({ risk: '', impact: 'Medium' as Priority, likelihood: 'Medium' as Priority, mitigation: '', owner: '' })
  if (!user) return null
  const manage = !readOnly && canManageProject(user, project) && !isStepDone(project, 's13')
  const body = <div className={cn('space-y-3', !embedded && 'p-4')}>
    {project.risks.length === 0 ? <p className="text-xs text-slate-500">No risks recorded yet. {embedded ? 'Add at least one below: something that could delay the work, raise the cost or harm safety, and how it will be handled.' : '(At least one is needed to approve the schedule at stage 3A.)'}</p> : <div className="overflow-x-auto"><table className="mini-table min-w-[640px]">
      <thead><tr><th>ID</th><th>Risk</th><th>Impact · likelihood</th><th>Mitigation · owner</th><th>Status</th></tr></thead>
      <tbody>{project.risks.map(risk => <tr key={risk.id}>
        <td className="font-semibold">{risk.id}</td><td>{risk.risk}</td><td>{risk.impact} · {risk.likelihood}</td><td>{risk.mitigation}<span className="block text-[10px] text-slate-500">{risk.owner}</span></td>
        <td>{risk.status === 'Open' && manage ? <Button size="sm" variant="ghost" onClick={() => run(() => projectService.closeRisk(project.journeyId, risk.id, user), `${risk.id} closed`)}><CheckCircle2 size={13}/> Close</Button> : <Badge tone={risk.status === 'Open' ? 'orange' : 'green'}>{risk.status}</Badge>}</td>
      </tr>)}</tbody>
    </table></div>}
    {manage && <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2"><Field label="Risk" required><input value={form.risk} placeholder="e.g. Rain delays excavation and foundation work" onChange={event => setForm(value => ({ ...value, risk: event.target.value }))}/></Field></div>
        <Field label="Impact"><select value={form.impact} onChange={event => setForm(value => ({ ...value, impact: event.target.value as Priority }))}>{PRIORITIES.map(item => <option key={item}>{item}</option>)}</select></Field>
        <Field label="Likelihood"><select value={form.likelihood} onChange={event => setForm(value => ({ ...value, likelihood: event.target.value as Priority }))}>{PRIORITIES.map(item => <option key={item}>{item}</option>)}</select></Field>
        <Field label="Owner" required><input value={form.owner} placeholder="e.g. Contractor site engineer" onChange={event => setForm(value => ({ ...value, owner: event.target.value }))}/></Field>
        <div className="sm:col-span-2 lg:col-span-5"><Field label="Mitigation" required><input value={form.mitigation} placeholder="e.g. Finish excavation before the rains; keep a dewatering pump on site" onChange={event => setForm(value => ({ ...value, mitigation: event.target.value }))}/></Field></div>
      </div>
      <Button size="sm" variant="secondary" onClick={async () => { if (await run(() => projectService.addRisk(project.journeyId, form, user), 'Risk added')) setForm({ risk: '', impact: 'Medium', likelihood: 'Medium', mitigation: '', owner: '' }) }}><Plus size={14}/> Add risk</Button>
    </div>}
  </div>
  if (embedded) return <div id="pm-risks" className="scroll-mt-24 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
    <p className="text-xs font-bold text-slate-800">Project Risk Register <span className="font-normal text-slate-500">· at least one risk to finish stage 3A</span></p>
    <p className="mb-3 mt-0.5 text-[11px] text-slate-500">Also on the Customer &amp; changes tab, where it is kept up to date during construction.</p>
    {body}
  </div>
  return <Section id="pm-risks" title="Project Risk Register" description="Started with the plan at stage 3A and kept up to date">{body}</Section>
}

// --- Documents --------------------------------------------------------------------------------

export function DocumentsTab({ project }: { project: Project }) {
  const register = documentRegister(project)
  const kit = project.steps.s12b?.data ?? {}
  return <div className="space-y-5">
    <Section title="Mandatory project management documentation" description={`${register.filter(entry => entry.status !== 'Not yet').length} of ${register.length} in place`}>
      <div className="overflow-x-auto p-4"><table className="mini-table min-w-[640px]">
        <thead><tr><th>Sr. No.</th><th>Document</th><th>Where</th><th>Status</th><th>Detail</th></tr></thead>
        <tbody>{register.map(entry => <tr key={entry.number}><td>{entry.number}</td><td className="font-semibold text-slate-800">{entry.name}</td><td>{entry.stage}</td>
          <td><Badge tone={entry.status === 'Filed' ? 'green' : entry.status === 'Kept' ? 'teal' : 'slate'}>{entry.status}</Badge></td>
          <td>{parseFiles(entry.detail).some(file => file.id) || /\.(pdf|xlsx|jpg|docx)$/i.test(entry.detail) ? <FileName name={entry.detail}/> : entry.detail}</td></tr>)}</tbody>
      </table></div>
    </Section>
    <Section title="Customer Handover Kit" description="Prepared at stage 12B and handed over at stage 13. The Final Project Handover Certificate is signed by the relevant parties in accordance with the Tri-Party Agreement.">
      <div className="overflow-x-auto p-4"><table className="mini-table min-w-[480px]">
        <thead><tr><th>Sr. No.</th><th>Documents / items</th><th>Status</th></tr></thead>
        <tbody>{HANDOVER_KIT.map((item, index) => <tr key={item.key}><td>{index + 1}</td><td>{item.label}</td><td>{kit[item.key] === 'Yes' ? <Badge tone="green">{project.steps.s13?.completedAt ? 'Handed over' : 'Ready'}</Badge> : kit[item.key] === 'N/A' ? <Badge tone="slate">Not applicable</Badge> : <Badge tone="slate">Not yet</Badge>}</td></tr>)}</tbody>
      </table></div>
    </Section>
    <Section title="Handed over by Architecture" description={`Joint handover meeting ${formatDate(project.handover.meetingAt)}`}>
      <dl className="grid gap-4 p-4 sm:grid-cols-2">
        <Fact label="Drawings (frozen plan, structural, MEP, coordinated)" value={<FileName name={project.handover.drawings}/>}/>
        <Fact label="GFC drawings" value={<FileName name={project.handover.approvals.gfcFileName}/>}/>
        <Fact label="BOQ" value={<FileName name={project.handover.boqFileName}/>}/>
        <Fact label="Final quotation" value={<FileName name={project.handover.finalQuotation.fileName}/>}/>
        <Fact label="Tri-party agreement" value={<FileName name={project.handover.agreement.fileName}/>}/>
        <Fact label="Building permit" value={`${project.handover.approvals.permit} · ${project.handover.approvals.authority}`}/>
      </dl>
    </Section>
  </div>
}

