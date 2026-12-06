import { CheckCircle2, Save } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { useData } from '../../contexts/DataContext'
import { CONSTRUCTION_STAGES, type CheckItem } from '../../lib/checklists'
import { canDoStep, milestoneAmount, stepBlocker, stepById, stepMissing, type StepField } from '../../lib/rules'
import { cn, formatDate, formatINR, fromLocalInput, parseAmount, toLocalInput } from '../../lib/utils'
import { projectService } from '../../services/projectService'
import type { Project, StepId } from '../../types'
import { AnswerChoice, Fact, FileInput, FileName, Missing } from '../pm'
import { Badge, Button, Field } from '../ui'
import { Risks } from './RegistersTabs'

/** Values to start an empty stage with: what earlier stages or Architecture already know. */
export function stepDefaults(project: Project, step: StepId): Record<string, string> {
  switch (step) {
    case 's11': return { handoverDate: '' }
    case 's13': return { handedOverOn: project.steps.s11?.data.handoverDate ?? '' }
    default: return {}
  }
}

export function formatValue(field: StepField, value: string) {
  if (!value) return '—'
  if (field.kind === 'datetime') return formatDate(value)
  if (field.kind === 'date') return formatDate(value, false)
  if (field.kind === 'amount') return formatINR(parseAmount(value))
  if (field.kind === 'file') return <FileName name={value}/>
  return value
}

const groupsOf = (items: CheckItem[]) => [...new Set(items.map(item => item.group ?? ''))]

/** A done stage: its answers, read-only. */
export function StepSummary({ project, step }: { project: Project; step: StepId }) {
  const record = project.steps[step]
  const def = stepById(step)
  if (!record) return null
  const checklist = def.checklist ?? []
  const no = checklist.filter(item => record.data[item.key] === 'No')
  const na = checklist.filter(item => record.data[item.key] === 'N/A')
  return <div className="space-y-4">
    <dl className="grid gap-4 sm:grid-cols-2">
      {def.fields.filter(field => record.data[field.key]).map(field => <div key={field.key} className={field.kind === 'textarea' ? 'sm:col-span-2' : ''}><Fact label={field.label} value={formatValue(field, record.data[field.key])}/></div>)}
    </dl>
    {step === 's3a' && <ScheduleTable data={record.data} project={project} readOnly/>}
    {checklist.length > 0 && <div className="rounded-lg border border-slate-200 p-3 text-xs">
      <strong className="text-slate-800">{def.checklistTitle}: {checklist.length - no.length - na.length} of {checklist.length} Yes{na.length ? `, ${na.length} not applicable` : ''}{no.length ? `, ${no.length} No` : ''}</strong>
      {no.length > 0 && <ul className="mt-2 space-y-1">{no.map(item => <li key={item.key} className="text-red-700">✗ {item.label}{record.data[`${item.key}_note`] ? `: ${record.data[`${item.key}_note`]}` : ''}</li>)}</ul>}
      {na.length > 0 && <p className="mt-1 text-slate-500">Not applicable: {na.map(item => item.label).join(' · ')}</p>}
    </div>}
    {record.completedAt && <p className="flex items-center gap-1.5 text-[11px] font-semibold text-green-700"><CheckCircle2 size={13}/> Done {formatDate(record.completedAt)} · {record.completedBy}</p>}
  </div>
}

/** The Baseline Construction Schedule: planned start and finish for each construction stage, with its milestone. */
function ScheduleTable({ project, data, readOnly, set }: { project: Project; data: Record<string, string>; readOnly?: boolean; set?: (key: string, value: string) => void }) {
  return <div className="overflow-x-auto rounded-lg border border-slate-200">
    <table className="mini-table min-w-[560px]">
      <thead><tr><th>Construction stage</th><th>Planned start</th><th>Planned finish</th><th>Milestone payment</th></tr></thead>
      <tbody>{CONSTRUCTION_STAGES.map(stage => <tr key={stage.id}>
        <td className="font-semibold text-slate-800">{stage.title}</td>
        {(['Start', 'Finish'] as const).map(part => <td key={part}>{readOnly
          ? formatDate(data[`${stage.id}${part}`], false)
          : <input className="input" type="date" aria-label={`${stage.title}: planned ${part.toLowerCase()}`} value={data[`${stage.id}${part}`] ?? ''} onChange={event => set!(`${stage.id}${part}`, event.target.value)}/>}</td>)}
        <td>{stage.percent}% · {formatINR(milestoneAmount(project, stage.id))}</td>
      </tr>)}</tbody>
    </table>
  </div>
}

/** One checklist, grouped, with a Yes / No (/ N/A) per item and a comment where it says No. */
export function ChecklistInput({ step, items, values, set, disabled, noAllowed }: { step: string; items: CheckItem[]; values: Record<string, string>; set: (key: string, value: string) => void; disabled: boolean; noAllowed?: boolean }) {
  return <div className="space-y-3">
    {groupsOf(items).map(group => <div key={group} className="rounded-lg border border-slate-200 px-3">
      {group && <p className="pt-3 text-[11px] font-bold uppercase tracking-wide text-teal-700">{group}</p>}
      {items.filter(item => (item.group ?? '') === group).map(item => <div key={item.key} className="answer-row">
        <span className="text-xs text-slate-700"><span className="mr-1 font-semibold text-slate-400">{item.key.replace(/^\D+/, '')}.</span>{item.label}{item.before && <span className="block text-[10px] text-slate-500">Inspection required before: {item.before}</span>}</span>
        <AnswerChoice name={`${step}-${item.key}`} label={item.label} value={values[item.key] ?? ''} allowNA={item.allowNA} disabled={disabled} onChange={value => set(item.key, value)}/>
        {values[item.key] === 'No' && <div className="answer-note">{noAllowed
          ? <textarea className="input min-h-[60px]" aria-label={`${item.label}: what is wrong`} placeholder="Description / comments: what is wrong" value={values[`${item.key}_note`] ?? ''} disabled={disabled} onChange={event => set(`${item.key}_note`, event.target.value)}/>
          : <p className="text-[11px] text-red-700">Not in place yet: the stage can’t be done until it is.</p>}</div>}
      </div>)}
    </div>)}
  </div>
}

/** The form for one open stage: save the answers as a draft, or mark the stage done (frozen after). */
export function StepForm({ project, step, readOnly }: { project: Project; step: StepId; readOnly: boolean }) {
  const { user } = useAuth()
  const { users, run } = useData()
  const def = stepById(step)
  const [values, setValues] = useState<Record<string, string>>(() => ({ ...stepDefaults(project, step), ...project.steps[step]?.data }))
  if (!user) return null
  const allowed = canDoStep(user, project, step)
  const locked = readOnly || !allowed
  const set = (key: string, value: string) => setValues(current => ({ ...current, [key]: value }))
  const missing = stepMissing(project, step, values)
  const blocker = stepBlocker(step, values)
  const id = (field: StepField) => `${step}-${field.key}`
  const engineers = users.filter(item => item.role === 'quality_engineer')

  return <div className="space-y-4">
    <fieldset disabled={locked} className="grid gap-3 sm:grid-cols-2">
      {def.fields.map(field => <div key={field.key} className={cn(field.kind === 'textarea' && 'sm:col-span-2')}>
        <Field label={field.label} required={field.required} hint={field.kind === 'file' ? undefined : field.hint}>
          {field.kind === 'textarea' ? <textarea id={id(field)} value={values[field.key] ?? ''} placeholder={field.placeholder} onChange={event => set(field.key, event.target.value)}/>
            : field.kind === 'select' ? <select id={id(field)} value={values[field.key] ?? ''} onChange={event => set(field.key, event.target.value)}><option value="">Choose…</option>{field.options!.map(option => <option key={option}>{option}</option>)}</select>
            : field.kind === 'quality-engineer' ? <select id={id(field)} value={values[field.key] ?? ''} onChange={event => set(field.key, event.target.value)}><option value="">Choose…</option>{engineers.map(item => <option key={item.id}>{item.name}</option>)}</select>
            : field.kind === 'datetime' ? <input id={id(field)} type="datetime-local" value={toLocalInput(values[field.key])} onChange={event => set(field.key, fromLocalInput(event.target.value))}/>
            : field.kind === 'date' ? <input id={id(field)} type="date" value={values[field.key] ?? ''} onChange={event => set(field.key, event.target.value)}/>
            : field.kind === 'file' ? <FileInput id={id(field)} value={values[field.key] ?? ''} onChange={names => set(field.key, names)} disabled={locked}/>
            : <input id={id(field)} inputMode={field.kind === 'amount' ? 'numeric' : undefined} value={values[field.key] ?? ''} placeholder={field.placeholder} onChange={event => set(field.key, event.target.value)}/>}
        </Field>
        {field.kind === 'file' && field.hint && <p className="mt-1 text-[11px] text-slate-500">{field.hint}</p>}
      </div>)}
    </fieldset>
    {step === 's3a' && <ScheduleTable project={project} data={values} set={set} readOnly={locked}/>}
    {step === 's3a' && <Risks project={project} readOnly={readOnly} embedded/>}
    {def.checklist && <div>
      <p className="mb-2 text-xs font-bold text-slate-800">{def.checklistTitle}</p>
      <ChecklistInput step={step} items={def.checklist} values={values} set={set} disabled={locked} noAllowed={def.noAllowed}/>
    </div>}
    {!readOnly && (allowed ? <>
      {blocker && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">{blocker}</div>}
      <Missing items={missing}/>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => run(() => projectService.saveStep(project.journeyId, step, values, user), `Stage ${def.code} saved`)}><Save size={15}/> Save draft</Button>
        <Button onClick={() => run(() => projectService.completeStep(project.journeyId, step, values, user), `Stage ${def.code} done`)}><CheckCircle2 size={15}/> Mark stage {def.code} done</Button>
      </div>
      {project.steps[step]?.savedAt && <p className="text-[11px] text-slate-400">Draft saved {formatDate(project.steps[step]!.savedAt)}</p>}
    </> : <p className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500"><Badge tone="slate">View only</Badge>{def.doer === 'quality' ? 'The Quality Engineer records this stage.' : 'The project’s project manager (or the Head) records this stage.'}</p>)}
  </div>
}
