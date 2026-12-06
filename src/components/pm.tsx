import { ArrowRight, Check } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { CONSTRUCTION_STAGES } from '../lib/checklists'
import {
  awaitingSignOff, crmStatus, currentConstructionStage, currentPhase, isConstructionStageDone, isPhaseDone, PHASES, stageLabel, statusFields, type Tone,
} from '../lib/rules'
import { cn } from '../lib/utils'
import type { Answer, Project } from '../types'
import { FileInput, FileList } from './files'
import { missingTarget, useProjectNav } from './project/nav'
import { Badge, Card } from './ui'

const STATUS_TONES: Record<string, Tone> = {
  'Project Closed': 'slate', 'Warranty Support Active': 'green', 'Project Handed Over': 'green', 'Ready for Handover': 'green',
  'Quality Inspection Pending': 'amber', 'Quality Rectification Pending': 'red', 'Milestone Payment Pending': 'orange', 'Final Settlement In Progress': 'orange',
  'Snag Rectification In Progress': 'red', 'Final Inspection In Progress': 'amber', 'Quality Inspection Cleared': 'green', 'Final Quality Clearance Received': 'green',
  'Customer Acceptance Received': 'violet', 'Customer Walkthrough Pending': 'violet',
}

/** The CRM status (from the document's table), with its process owner. */
export function StatusBadge({ project, showOwner = false }: { project: Project; showOwner?: boolean }) {
  const { status, owner } = crmStatus(project)
  return <span className="inline-flex flex-col items-start gap-0.5">
    <Badge tone={STATUS_TONES[status] ?? (status.endsWith('In Progress') ? 'teal' : 'blue')}>{status}</Badge>
    {showOwner && <span className="text-[10px] text-slate-500">Owner: {owner}</span>}
  </span>
}

export function StageBadge({ project }: { project: Project }) {
  const phase = currentPhase(project)
  const tone: Tone = !phase ? 'slate' : awaitingSignOff(project) ? 'amber' : phase.checkpoint ? 'orange' : phase.id === 'construction' ? 'teal' : 'blue'
  return <Badge tone={tone}>{stageLabel(project)}</Badge>
}

/** Construction, quality, payment, customer approvals and escalations, tracked side by side. */
export function StatusFields({ project, dark = false }: { project: Project; dark?: boolean }) {
  const fields = statusFields(project)
  if (dark) return <dl className="status-grid">{fields.map(field => <div key={field.label} className="status-cell"><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>
  return <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{fields.map(field => <div key={field.label} className="min-w-0"><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{field.label}</dt><dd className="mt-1"><Badge tone={field.tone}>{field.value}</Badge></dd></div>)}</dl>
}

/** The master flow as a strip: stages 1–4, checkpoint 1, the nine construction stages, then 9–14. */
export function PhaseStrip({ project }: { project: Project }) {
  const current = currentPhase(project)
  const constructionStage = current?.id === 'construction' ? currentConstructionStage(project) : null
  const strip = useRef<HTMLOListElement>(null)
  // On a phone the strip scrolls sideways: show the current step, not stage 1.
  useEffect(() => {
    const list = strip.current
    const step = list?.querySelector<HTMLElement>('[aria-current=step]')
    if (list && step) list.scrollLeft = step.offsetLeft - list.offsetLeft - list.clientWidth / 2 + step.clientWidth / 2
  }, [current?.id, constructionStage?.id])
  const chip = (key: string, label: string, title: string, done: boolean, isCurrent: boolean, checkpoint = false) => (
    <li key={key} title={title} className={cn('stage-step', done && 'done', isCurrent && 'current', checkpoint && 'checkpoint')} aria-current={isCurrent ? 'step' : undefined}>{done && <Check size={12}/>}{label}</li>
  )
  return <ol ref={strip} className="stage-strip" aria-label="Project management stages">
    {PHASES.flatMap(phase => {
      if (phase.id === 'construction') {
        return CONSTRUCTION_STAGES.map(stage => chip(stage.id, stage.title, `Stages 5–8 · ${stage.title}`, isConstructionStageDone(project, stage.id), constructionStage?.id === stage.id))
      }
      const done = isPhaseDone(project, phase)
      return [chip(phase.id, phase.checkpoint ? `CP${phase.label.slice(-1)}` : phase.label.replace('Stage ', 'S'), `${phase.label}: ${phase.title}`, done, current?.id === phase.id, !!phase.checkpoint)]
    })}
  </ol>
}

/** Radio buttons styled as chips. */
export function ChoiceGroup<T extends string>({ name, options, value, onChange, disabled, label }: {
  name: string; options: readonly T[]; value: T | ''; onChange: (value: T) => void; disabled?: boolean; label: string
}) {
  return <div role="radiogroup" aria-label={label} className="choice-group">
    {options.map(option => <label key={option} className="choice">
      <input type="radio" name={name} value={option} checked={value === option} disabled={disabled} onChange={() => onChange(option)}/>
      {option}
    </label>)}
  </div>
}

/** Yes / No (/ N/A) for one checklist item. */
export function AnswerChoice({ name, value, onChange, allowNA, allowNo = true, disabled, label, yesLabel = 'Yes' }: {
  name: string; value: string; onChange: (value: Answer) => void; allowNA?: boolean; allowNo?: boolean; disabled?: boolean; label: string; yesLabel?: string
}) {
  const options: Answer[] = ['Yes', ...(allowNo ? ['No' as const] : []), ...(allowNA ? ['N/A' as const] : [])]
  return <div role="radiogroup" aria-label={label} className="answer-choice">
    {options.map(option => <label key={option} className={option === 'No' ? 'no' : ''}>
      <input type="radio" name={name} value={option} checked={value === option} disabled={disabled} onChange={() => onChange(option)}/>{option === 'Yes' ? yesLabel : option}
    </label>)}
  </div>
}

/** What is still needed, one item per line. An item done elsewhere (a register on another tab) links there. */
export function Missing({ items, title = 'Still needed' }: { items: string[]; title?: string }) {
  const go = useProjectNav()
  if (!items.length) return null
  return <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
    <strong className="block">{title} ({items.length})</strong>
    <ul className="mt-1.5 space-y-1 leading-5">{items.map(item => {
      const target = go ? missingTarget(item) : null
      return <li key={item} className="flex flex-wrap items-baseline gap-x-2">
        <span className="before:mr-1.5 before:content-['•']">{item}</span>
        {target && <button type="button" className="inline-flex items-center gap-1 font-bold text-amber-950 underline decoration-amber-400 underline-offset-2 hover:decoration-amber-700" onClick={() => go!(target)}>{target.action} <ArrowRight size={12}/></button>}
      </li>
    })}</ul>
  </div>
}

export function Fact({ label, value }: { label: string; value: ReactNode }) {
  return <div className="min-w-0"><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</dt><dd className="mt-1 break-words text-sm font-semibold text-slate-800">{value || '—'}</dd></div>
}

/** Files in a value; uploaded ones open on click (CRM corrections, item 10). */
export function FileName({ name }: { name: string }) {
  return <FileList value={name}/>
}

export { FileInput }

export function Section({ id, title, description, actions, children, className }: { id?: string; title: string; description?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return <Card id={id} className={cn(id && 'scroll-mt-24', className)}>
    <div className="section-title"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{actions}</div>
    {children}
  </Card>
}

export function ReadOnlyNote({ children }: { children: ReactNode }) {
  return <p className="text-[11px] text-slate-500">{children}</p>
}
