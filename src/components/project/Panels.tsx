import { ArrowRight, BadgeIndianRupee, CheckCircle2, ClipboardPlus, Lock, Send, ShieldCheck, Undo2, UserRoundCog, XCircle } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { useData } from '../../contexts/DataContext'
import { DEFECT_LIABILITY_MONTHS, FINAL_INSPECTION } from '../../lib/checklists'
import {
  canManageProject, canSignOff, CHECKPOINTS, checkpointChecks, checkpointMissing, closeMissing, finalInspectionNoItems, isQuality, isStepDone, isStepOpen,
  moneySummary, signerLabel,
} from '../../lib/rules'
import { formatDate, formatINR, parseAmount, today } from '../../lib/utils'
import { projectService } from '../../services/projectService'
import type { Priority, Project, ServiceCategory, SignedCheckpointId, Snag, SnagSource } from '../../types'
import { Fact, FileInput, FileName, Missing } from '../pm'
import { missingTarget, useProjectNav } from './nav'
import { Badge, Button, EmptyState, Field } from '../ui'

const PRIORITIES: Priority[] = ['Low', 'Medium', 'High']

/** Checkpoints 1, 3 and 4: the project manager asks; the Head (1, 4) or the Quality Engineer (3) signs off or sends back. */
export function CheckpointPanel({ project, checkpoint, readOnly }: { project: Project; checkpoint: SignedCheckpointId; readOnly: boolean }) {
  const { user } = useAuth()
  const { run } = useData()
  const go = useProjectNav()
  const [note, setNote] = useState('')
  if (!user) return null
  const record = project.checkpoints[checkpoint]
  const mayDecide = canSignOff(user, project, checkpoint)
  const mayAsk = canManageProject(user, project)
  const done = !!record?.signedOff
  return <div className="space-y-4">
    <p className="text-xs leading-5 text-slate-600">{CHECKPOINTS[checkpoint].clears} Signed off by {signerLabel(checkpoint)}; nobody signs off their own project.</p>
    <ul className="grid gap-2 sm:grid-cols-2">{checkpointChecks(project, checkpoint).map(check => {
      const target = !check.ok && go ? missingTarget(check.label) : null
      return <li key={check.label} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">{check.ok ? <CheckCircle2 size={14} className="shrink-0 text-green-600"/> : <XCircle size={14} className="shrink-0 text-red-500"/>}{check.label}
        {target && <button type="button" className="inline-flex items-center gap-1 font-bold text-slate-800 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-600" onClick={() => go!(target)}>{target.action} <ArrowRight size={12}/></button>}</li>
    })}</ul>
    {record?.returns.map(item => <p key={item.at} className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900"><Undo2 size={13} className="mr-1 inline"/>Sent back by {item.by}, {formatDate(item.at)}: {item.reason}</p>)}
    {done ? <p className="flex items-center gap-1.5 text-xs font-semibold text-green-700"><ShieldCheck size={15}/> Signed off by {record!.signedOff!.by}, {formatDate(record!.signedOff!.at)}{record!.signedOff!.note ? `: ${record!.signedOff!.note}` : ''}</p>
      : record?.requested ? <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
        <p className="text-xs text-amber-900"><strong>Waiting for {signerLabel(checkpoint)}</strong> since {formatDate(record.requested.at)} ({record.requested.by}){record.requested.note ? `: “${record.requested.note}”` : ''}</p>
        {mayDecide && !readOnly && <>
          <Field label="Note (needed to send back)"><textarea value={note} onChange={event => setNote(event.target.value)}/></Field>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => run(() => projectService.signOff(project.journeyId, checkpoint, note, user), 'Checkpoint signed off')}><ShieldCheck size={15}/> Sign off</Button>
            <Button variant="secondary" onClick={async () => { if (await run(() => projectService.sendBack(project.journeyId, checkpoint, note, user), 'Sent back to the project manager')) setNote('') }}><Undo2 size={15}/> Send back</Button>
          </div>
        </>}
        {!mayDecide && <p className="text-[11px] text-amber-800">Only {signerLabel(checkpoint)} can sign this off.</p>}
      </div>
      : !readOnly && (mayAsk ? <div className="space-y-3">
        <Missing items={checkpointMissing(project, checkpoint)} title="Before asking for sign-off"/>
        <Field label="Note for the reviewer"><input value={note} onChange={event => setNote(event.target.value)} placeholder="What to look at"/></Field>
        <Button onClick={async () => { if (await run(() => projectService.requestSignOff(project.journeyId, checkpoint, note, user), 'Sign-off requested')) setNote('') }}><Send size={15}/> Ask for sign-off</Button>
      </div> : <p className="text-[11px] text-slate-500">The project manager asks for sign-off.</p>)}
  </div>
}

/** Stage 2, first part: the Head of Project Management allocates the project manager. */
export function AllocationPanel({ project, readOnly }: { project: Project; readOnly: boolean }) {
  const { user } = useAuth()
  const { users, run } = useData()
  const managers = users.filter(item => item.role === 'project_manager')
  const [target, setTarget] = useState(project.projectManagerId)
  const [note, setNote] = useState('')
  if (!user) return null
  const current = users.find(item => item.id === project.projectManagerId)?.name ?? project.projectManagerId
  return <div className="space-y-3 rounded-lg border border-slate-200 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm text-slate-900">Project manager allocation</strong><span className="text-[11px] text-slate-500">Project Management Head</span></div>
    {project.allocation
      ? <p className="flex items-center gap-1.5 text-xs text-green-800"><CheckCircle2 size={14}/> {current}, allocated by {project.allocation.by} on {formatDate(project.allocation.at)}{project.allocation.note ? `: ${project.allocation.note}` : ''}</p>
      : <p className="text-xs text-slate-600">Named at the Architecture handover meeting: <strong>{project.handover.projectManager}</strong>. The Head confirms or changes it.</p>}
    {!readOnly && user.role === 'head' && (!project.allocation || !isStepDone(project, 's13')) && <div className="grid gap-3 sm:grid-cols-[220px_1fr_auto] sm:items-end">
      <Field label="Project manager"><select value={target} onChange={event => setTarget(event.target.value)}>{managers.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
      <Field label={project.allocation ? 'Reason for the change' : 'Note'}><input value={note} onChange={event => setNote(event.target.value)}/></Field>
      <Button variant="secondary" onClick={async () => { if (await run(() => projectService.allocate(project.journeyId, target, note, user), project.allocation ? 'Project manager changed' : 'Project manager allocated')) setNote('') }}><UserRoundCog size={15}/> {project.allocation ? 'Change' : 'Allocate'}</Button>
    </div>}
    {!project.allocation && user.role !== 'head' && <p className="text-[11px] text-amber-800">Waiting for the Head of Project Management. The kickoff can be prepared meanwhile.</p>}
  </div>
}

/** Stage 12A: the reconciliation of the contract value with everything received, and the final settlement. */
export function SettlementPanel({ project, readOnly }: { project: Project; readOnly: boolean }) {
  const { user } = useAuth()
  const { run } = useData()
  const money = moneySummary(project)
  const [amount, setAmount] = useState(money.balance ? String(money.balance) : '')
  const [reference, setReference] = useState('')
  const [paidAt, setPaidAt] = useState('')
  if (!user) return null
  return <div className="space-y-3">
    <dl className="grid gap-4 sm:grid-cols-3">
      <Fact label="Contract value" value={`${formatINR(money.contractValue)}${money.variations ? ` (incl. ${formatINR(money.variations)} variations)` : ''}`}/>
      <Fact label="Received" value={formatINR(money.received)}/>
      <Fact label="Balance" value={<span className={money.balance ? 'text-red-700' : 'text-green-700'}>{formatINR(money.balance)}</span>}/>
    </dl>
    <div className="overflow-hidden rounded-lg border border-slate-200 text-xs">
      <div className="flex justify-between gap-3 border-b border-slate-100 bg-slate-50 px-3 py-2"><span>Initial 20% (collected by Architecture)</span><strong className="whitespace-nowrap">{formatINR(money.initial)}</strong></div>
      <div className="flex justify-between gap-3 border-b border-slate-100 px-3 py-2"><span>Milestone payments received ({money.milestones.filter(item => item.received).length} of 9)</span><strong className="whitespace-nowrap">{formatINR(money.milestonesReceived)}</strong></div>
      {project.settlements.map(payment => <div key={payment.id} className="flex justify-between gap-3 border-b border-slate-100 px-3 py-2 last:border-0"><span>Final settlement · {payment.reference} · {formatDate(payment.paidAt, false)}</span><strong className="whitespace-nowrap">{formatINR(payment.amount)}</strong></div>)}
    </div>
    <p className="text-[11px] text-slate-500">Final settlement = 5% of the contract ({formatINR(money.finalSettlementDue - money.variations)}) plus approved variations ({formatINR(money.variations)}).</p>
    {!readOnly && isStepOpen(project, 's12a') && canManageProject(user, project) && money.balance > 0 && <div className="space-y-3 rounded-lg border border-slate-200 p-3">
      <span className="block text-xs font-semibold text-slate-700">Record a payment received by Finance & Accounts</span>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Amount (₹)" required hint={parseAmount(amount) ? formatINR(parseAmount(amount)) : undefined}><input inputMode="numeric" value={amount} onChange={event => setAmount(event.target.value)}/></Field>
        <Field label="Payment reference" required><input value={reference} onChange={event => setReference(event.target.value)} placeholder="UTR or receipt number"/></Field>
        <Field label="Received on" required><input type="date" value={paidAt} onChange={event => setPaidAt(event.target.value)}/></Field>
      </div>
      <Button variant="gold" onClick={async () => { if (await run(() => projectService.recordSettlement(project.journeyId, { amount: parseAmount(amount), reference, paidAt }, user), 'Payment recorded')) { setReference(''); setPaidAt('') } }}><BadgeIndianRupee size={15}/> Record payment</Button>
    </div>}
  </div>
}

/** The snag list (stage 10) and the customer's defects (stage 11): owner, target date, before/after photographs, reinspection. */
export function SnagPanel({ project, readOnly, only }: { project: Project; readOnly: boolean; only?: SnagSource }) {
  const { user } = useAuth()
  const { run } = useData()
  const noItems = only === 'Customer walkthrough' ? [] : finalInspectionNoItems(project)
  const snags = only ? project.snags.filter(snag => snag.source === only) : project.snags
  const [form, setForm] = useState({ issue: '', location: '', priority: 'Medium' as Priority, owner: '', targetDate: '', beforePhoto: '', checklistItem: '' })
  if (!user) return null
  const canAdd = !readOnly && (isStepOpen(project, 's10') || isStepOpen(project, 's11')) && (isQuality(user) || canManageProject(user, project))
  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))
  return <div id="pm-snags" className="scroll-mt-24 space-y-4">
    {noItems.length > 0 && <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
      <strong className="block text-slate-800">From the final quality inspection (stage 9)</strong>
      <ul className="mt-1 space-y-0.5">{noItems.map(item => {
        const covered = project.snags.filter(snag => snag.checklistItem === item.key)
        return <li key={item.key}>{covered.length ? '✓' : '•'} {item.label}{project.steps.s9?.data[`${item.key}_note`] ? `: ${project.steps.s9.data[`${item.key}_note`]}` : ''} {covered.length ? <span className="text-slate-500">({covered.map(snag => snag.id).join(', ')})</span> : <Badge tone="amber">needs a snag</Badge>}</li>
      })}</ul>
    </div>}
    {snags.length === 0 ? <EmptyState title="No snags" description={only === 'Customer walkthrough' ? 'Defects the customer points out at the walkthrough go here, with an owner, a target date and photographs.' : 'Snags come from the final inspection and the customer walkthrough.'}/> : <div className="overflow-x-auto"><table className="mini-table min-w-[760px]">
      <thead><tr><th>Snag ID</th><th>Issue identified</th><th>Location</th><th>Priority</th><th>Owner · target</th><th>Status</th><th>Evidence</th><th/></tr></thead>
      <tbody>{snags.map(snag => <SnagRow key={snag.id} project={project} snag={snag} readOnly={readOnly}/>)}</tbody>
    </table></div>}
    {canAdd && <div className="space-y-3 rounded-lg border border-slate-200 p-3">
      <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"><ClipboardPlus size={14}/> Add a snag {isStepOpen(project, 's11') ? '(found at the customer walkthrough)' : ''}</span>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Issue identified" required><input value={form.issue} onChange={event => set('issue', event.target.value)}/></Field>
        <Field label="Location" required><input value={form.location} onChange={event => set('location', event.target.value)} placeholder="e.g. Master bathroom"/></Field>
        <Field label="Priority" required><select value={form.priority} onChange={event => set('priority', event.target.value)}>{PRIORITIES.map(item => <option key={item}>{item}</option>)}</select></Field>
        <Field label="Owner (contractor’s person)" required><input value={form.owner} onChange={event => set('owner', event.target.value)}/></Field>
        <Field label="Target completion date" required><input type="date" value={form.targetDate} onChange={event => set('targetDate', event.target.value)}/></Field>
        <Field label="Before photograph" required><FileInput label="Before photograph" value={form.beforePhoto} onChange={names => set('beforePhoto', names)}/></Field>
        {isStepOpen(project, 's10') && <Field label="Final inspection item"><select value={form.checklistItem} onChange={event => set('checklistItem', event.target.value)}><option value="">Not from the checklist</option>{noItems.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select></Field>}
      </div>
      <Button size="sm" variant="secondary" onClick={async () => { if (await run(() => projectService.addSnag(project.journeyId, form, user), 'Snag added')) setForm({ issue: '', location: '', priority: 'Medium', owner: '', targetDate: '', beforePhoto: '', checklistItem: '' }) }}><ClipboardPlus size={14}/> Add snag</Button>
    </div>}
  </div>
}

function SnagRow({ project, snag, readOnly }: { project: Project; snag: Snag; readOnly: boolean }) {
  const { user } = useAuth()
  const { run } = useData()
  const [after, setAfter] = useState('')
  const [evidence, setEvidence] = useState('')
  const [note, setNote] = useState('')
  if (!user) return null
  const pm = !readOnly && canManageProject(user, project) && snag.status !== 'Closed'
  const qe = !readOnly && isQuality(user) && snag.status !== 'Closed' && !!snag.rectified
  const tone = snag.status === 'Closed' ? 'green' : snag.status === 'In progress' ? 'orange' : 'slate'
  return <tr>
    <td className="font-semibold">{snag.id}<span className="block text-[10px] font-normal text-slate-500">{snag.source}</span></td>
    <td>{snag.issue}{snag.checklistItem && <span className="block text-[10px] text-slate-500">{FINAL_INSPECTION.find(item => item.key === snag.checklistItem)?.label}</span>}</td>
    <td>{snag.location}</td>
    <td><Badge tone={snag.priority === 'High' ? 'red' : snag.priority === 'Medium' ? 'amber' : 'slate'}>{snag.priority}</Badge></td>
    <td>{snag.owner}<span className={`block text-[10px] ${snag.status !== 'Closed' && snag.targetDate < today() ? 'font-bold text-red-600' : 'text-slate-500'}`}>by {formatDate(snag.targetDate, false)}</span></td>
    <td><Badge tone={tone}>{snag.status}</Badge>{snag.rectified && snag.status !== 'Closed' && <span className="block text-[10px] text-amber-700">Awaiting reinspection</span>}{snag.reopened.length > 0 && <span className="block text-[10px] text-red-600">Reopened {snag.reopened.length}×</span>}</td>
    <td className="text-[11px]"><span className="block">Before: <FileName name={snag.beforePhoto}/></span>{snag.rectified && <span className="block">After: <FileName name={snag.rectified.afterPhoto}/></span>}{snag.reinspection && <span className="block">Reinspection: <FileName name={snag.reinspection.evidence}/> ({snag.reinspection.by})</span>}</td>
    <td className="min-w-[180px]">
      {pm && snag.status === 'Open' && !snag.rectified && <Button size="sm" variant="ghost" onClick={() => run(() => projectService.startSnag(project.journeyId, snag.id, user), `${snag.id} in progress`)}>Start</Button>}
      {pm && !snag.rectified && <div className="mt-1 space-y-1"><FileInput label={`${snag.id} after photograph`} value={after} onChange={setAfter}/><Button size="sm" variant="secondary" onClick={() => run(() => projectService.rectifySnag(project.journeyId, snag.id, { afterPhoto: after, notes: '' }, user), `${snag.id} rectified`)}>Rectified</Button></div>}
      {qe && <div className="space-y-1"><FileInput label={`${snag.id} reinspection evidence`} value={evidence} onChange={setEvidence}/><input className="input" aria-label={`${snag.id} reinspection note`} placeholder="Note (needed to reopen)" value={note} onChange={event => setNote(event.target.value)}/>
        <div className="flex gap-1"><Button size="sm" onClick={() => run(() => projectService.reinspectSnag(project.journeyId, snag.id, { passed: true, evidence, note }, user), `${snag.id} closed`)}>Close</Button><Button size="sm" variant="secondary" onClick={() => run(() => projectService.reinspectSnag(project.journeyId, snag.id, { passed: false, evidence, note }, user), `${snag.id} reopened`)}>Reopen</Button></div></div>}
    </td>
  </tr>
}

/** Stage 14: the Warranty & Defect Liability Register, the service requests and the closure. */
export function WarrantyPanel({ project, readOnly }: { project: Project; readOnly: boolean }) {
  const { user } = useAuth()
  const { run } = useData()
  const [contact, setContact] = useState('KENNIX Customer Support, +91 172 400 2200')
  const [register, setRegister] = useState('')
  const [form, setForm] = useState({ reportedOn: today(), issue: '', location: '', category: 'Civil' as ServiceCategory, priority: 'Medium' as Priority })
  const [notes, setNotes] = useState('')
  const [resolution, setResolution] = useState<Record<string, string>>({})
  if (!user) return null
  const manage = !readOnly && canManageProject(user, project)
  return <div className="space-y-4">
    {project.warranty ? <dl className="grid gap-4 sm:grid-cols-4">
      <Fact label="Defect liability period" value={`${formatDate(project.warranty.startsOn, false)} – ${formatDate(project.warranty.endsOn, false)}`}/>
      <Fact label="Customer support" value={project.warranty.contact}/>
      <Fact label="Warranty & Defect Liability Register" value={<FileName name={project.warranty.register}/>}/>
      <Fact label="Started" value={`${formatDate(project.warranty.at, false)} · ${project.warranty.by}`}/>
    </dl> : manage ? <div className="space-y-3 rounded-lg border border-slate-200 p-3">
      <span className="block text-xs font-semibold text-slate-700">Start warranty support: {DEFECT_LIABILITY_MONTHS}-month defect liability period from the handover date ({project.steps.s13?.data.handedOverOn})</span>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Customer support contact" required><input value={contact} onChange={event => setContact(event.target.value)}/></Field>
        <Field label="Warranty & Defect Liability Register" required><FileInput label="Warranty & Defect Liability Register" value={register} onChange={setRegister}/></Field>
      </div>
      <Button onClick={() => run(() => projectService.startWarranty(project.journeyId, { contact, register }, user), 'Warranty support active')}><ShieldCheck size={15}/> Start warranty support</Button>
    </div> : <p className="text-xs text-slate-500">Warranty support starts once the project manager opens the register.</p>}

    {project.warranty && <div>
      <p className="mb-2 text-xs font-bold text-slate-800">Post-Construction Service Request Tracker</p>
      {project.serviceRequests.length === 0 ? <p className="text-xs text-slate-500">No service requests.</p> : <div className="overflow-x-auto"><table className="mini-table min-w-[720px]">
        <thead><tr><th>ID</th><th>Reported</th><th>Issue</th><th>Category · priority</th><th>Status</th><th/></tr></thead>
        <tbody>{project.serviceRequests.map(request => <tr key={request.id}>
          <td className="font-semibold">{request.id}</td>
          <td>{formatDate(request.reportedOn, false)}{request.underLiability && <span className="block text-[10px] text-teal-700">Defect liability: contractor</span>}</td>
          <td>{request.issue}<span className="block text-[10px] text-slate-500">{request.location}</span>{request.resolution && <span className="block text-[10px] text-green-700">{request.resolution.notes}</span>}</td>
          <td>{request.category} · {request.priority}</td>
          <td><Badge tone={request.status === 'Closed' ? 'green' : request.status === 'In progress' ? 'orange' : 'slate'}>{request.status}</Badge></td>
          <td className="min-w-[200px]">{manage && request.status !== 'Closed' && <div className="space-y-1">
            {request.status === 'Open' && <Button size="sm" variant="ghost" onClick={() => run(() => projectService.updateServiceRequest(project.journeyId, request.id, { status: 'In progress', notes: '' }, user), `${request.id} in progress`)}>Start</Button>}
            <input className="input" aria-label={`${request.id} resolution`} placeholder="How it was resolved" value={resolution[request.id] ?? ''} onChange={event => setResolution(current => ({ ...current, [request.id]: event.target.value }))}/>
            <Button size="sm" variant="secondary" onClick={() => run(() => projectService.updateServiceRequest(project.journeyId, request.id, { status: 'Closed', notes: resolution[request.id] ?? '' }, user), `${request.id} closed`)}>Close</Button>
          </div>}</td>
        </tr>)}</tbody>
      </table></div>}
      {manage && <div className="mt-3 space-y-3 rounded-lg border border-slate-200 p-3">
        <span className="block text-xs font-semibold text-slate-700">Log a service request</span>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Reported on" required><input type="date" value={form.reportedOn} onChange={event => setForm(current => ({ ...current, reportedOn: event.target.value }))}/></Field>
          <Field label="Issue" required><input value={form.issue} onChange={event => setForm(current => ({ ...current, issue: event.target.value }))}/></Field>
          <Field label="Location" required><input value={form.location} onChange={event => setForm(current => ({ ...current, location: event.target.value }))}/></Field>
          <Field label="Category"><select value={form.category} onChange={event => setForm(current => ({ ...current, category: event.target.value as ServiceCategory }))}>{(['Civil', 'Plumbing', 'Electrical', 'Waterproofing', 'Finishing', 'Other'] as const).map(item => <option key={item}>{item}</option>)}</select></Field>
          <Field label="Priority"><select value={form.priority} onChange={event => setForm(current => ({ ...current, priority: event.target.value as Priority }))}>{PRIORITIES.map(item => <option key={item}>{item}</option>)}</select></Field>
        </div>
        <Button size="sm" variant="secondary" onClick={async () => { if (await run(() => projectService.addServiceRequest(project.journeyId, form, user), 'Service request logged')) setForm(current => ({ ...current, issue: '', location: '' })) }}>Log request</Button>
      </div>}
    </div>}

    {project.closed ? <p className="flex items-center gap-2 rounded-lg bg-slate-100 p-3 text-xs text-slate-700"><Lock size={14}/> Project closed by {project.closed.by} on {formatDate(project.closed.at)}: {project.closed.notes}</p>
      : manage && project.warranty && <div className="space-y-3 rounded-lg border border-slate-200 p-3">
        <span className="block text-xs font-semibold text-slate-700">Close the project</span>
        <Missing items={closeMissing(project)} title="Before closing"/>
        <Field label="Closing notes" required><textarea value={notes} onChange={event => setNotes(event.target.value)}/></Field>
        <Button variant="secondary" onClick={() => run(() => projectService.closeProject(project.journeyId, notes, user), 'Project closed')}><Lock size={15}/> Close project</Button>
      </div>}
  </div>
}
