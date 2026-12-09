import { ChevronDown, ChevronRight, Lock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { CONSTRUCTION_STAGES } from '../../lib/checklists'
import {
  constructionStageState, currentConstructionStage, currentPhase, CYCLE_PARTS, isConstructionStageDone, isPhaseDone, isStepDone, PHASES, stepById, waitingFor, type Phase,
} from '../../lib/rules'
import { cn, formatDate } from '../../lib/utils'
import type { Project, StepId } from '../../types'
import { Badge, Button } from '../ui'
import { AllocationPanel, CheckpointPanel, SettlementPanel, SnagPanel, WarrantyPanel } from './Panels'
import { StepForm, StepSummary } from './StepForm'

/**
 * The master process flow, one card per stage or checkpoint. The current one is open; done ones show a
 * frozen summary; later ones are locked until everything before them is done. Stages 5–8 are one card
 * that shows the construction cycle; the work is on the Construction tab.
 */
export function StagesTab({ project, readOnly, onOpenTab, focusCurrent = false }: { project: Project; readOnly: boolean; onOpenTab: (tab: string) => void; focusCurrent?: boolean }) {
  const current = currentPhase(project)
  const currentRef = useRef<HTMLElement>(null)
  useEffect(() => { if (focusCurrent) currentRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }) }, [focusCurrent])
  const [open, setOpen] = useState<Set<string>>(() => new Set(current ? [current.id] : []))
  const toggle = (id: string) => setOpen(value => { const next = new Set(value); if (next.has(id)) next.delete(id); else next.add(id); return next })
  return <div className="space-y-3">
    {PHASES.map(phase => {
      const done = isPhaseDone(project, phase)
      const isCurrent = current?.id === phase.id
      const locked = !done && !isCurrent
      const expanded = open.has(phase.id)
      return <section key={phase.id} ref={isCurrent ? currentRef : undefined} className={cn('phase-card scroll-mt-24', done && 'done', isCurrent && 'current', locked && 'locked', phase.checkpoint && 'checkpoint')} aria-label={`${phase.label}: ${phase.title}`}>
        <button type="button" className="phase-head" aria-expanded={expanded} onClick={() => toggle(phase.id)}>
          <span className="phase-num">{phase.checkpoint ? `CP${phase.label.slice(-1)}` : phase.id === 'construction' ? '5–8' : phase.label.replace('Stage ', '')}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">{phase.label} · {phase.team}</span>
            <strong className="mt-0.5 block text-sm text-slate-900">{phase.title}</strong>
          </span>
          <PhaseStatus project={project} phase={phase} done={done} isCurrent={isCurrent}/>
          {expanded ? <ChevronDown size={16} className="mt-1 shrink-0 text-slate-400"/> : <ChevronRight size={16} className="mt-1 shrink-0 text-slate-400"/>}
        </button>
        {expanded && <div className="border-t border-slate-100 px-4 pb-4 pt-3 sm:px-5">
          {locked ? <p className="flex items-center gap-2 text-xs text-slate-500"><Lock size={13}/> Opens once {current?.label ?? 'the earlier stages'} is done.</p>
            : phase.checkpoint ? <CheckpointPanel project={project} checkpoint={phase.checkpoint} readOnly={readOnly}/>
            : phase.id === 'construction' ? <CycleSummary project={project} onOpen={() => onOpenTab('construction')}/>
            : phase.id === 'p14' ? <WarrantyPanel project={project} readOnly={readOnly}/>
            : <div className="space-y-5">{phase.steps.map(step => <StepBody key={step} project={project} step={step} parallel={phase.steps.length > 1} readOnly={readOnly}/>)}</div>}
        </div>}
      </section>
    })}
  </div>
}

function PhaseStatus({ project, phase, done, isCurrent }: { project: Project; phase: Phase; done: boolean; isCurrent: boolean }) {
  if (done) {
    const at = phase.checkpoint ? project.checkpoints[phase.checkpoint]?.signedOff?.at
      : phase.id === 'construction' ? project.construction.stages.finishing?.milestone.recommended?.at
      : phase.id === 'p14' ? project.closed?.at
      : phase.steps.map(step => project.steps[step]?.completedAt ?? '').sort().at(-1)
    return <Badge tone="green" className="shrink-0">{phase.id === 'p14' ? 'Closed' : 'Done'} {formatDate(at, false)}</Badge>
  }
  if (!isCurrent) return <Badge tone="slate" className="shrink-0">Locked</Badge>
  if (phase.checkpoint) return <Badge tone="amber" className="shrink-0">{project.checkpoints[phase.checkpoint]?.requested ? 'Awaiting sign-off' : 'Ask for sign-off'}</Badge>
  if (phase.id === 'construction') return <Badge tone="teal" className="shrink-0">{currentConstructionStage(project)?.title ?? 'In progress'}</Badge>
  if (phase.id === 'p14') return <Badge tone="teal" className="shrink-0">{project.warranty ? 'Warranty active' : 'To start'}</Badge>
  return <Badge tone="teal" className="shrink-0">In progress</Badge>
}

function CycleSummary({ project, onOpen }: { project: Project; onOpen: () => void }) {
  return <div className="space-y-3">
    <p className="text-xs leading-5 text-slate-600">Stages 5 to 8 operate as a recurring cycle throughout construction rather than a one-time activity: for every construction stage the contractor executes (5), KENNIX monitors (6A–6D), the Quality Engineer verifies (checkpoint 2), which requests the customer’s milestone payment (7) that Finance confirms; changes and escalations (8) run all along.</p>
    <div className="flex flex-wrap gap-1.5">{CYCLE_PARTS.map(part => <span key={part.code} title={part.text} className="flow-step">{part.code} · {part.title}</span>)}</div>
    <div className="flex flex-wrap gap-1.5">{CONSTRUCTION_STAGES.map(stage => {
      const state = constructionStageState(project, stage.id)
      return <span key={stage.id} className={cn('flow-step', isConstructionStageDone(project, stage.id) && 'done', currentConstructionStage(project)?.id === stage.id && project.construction.startedAt && 'current', state === 'Rectification pending' && 'bad')}>{stage.title}: {state}</span>
    })}</div>
    <Button variant="secondary" size="sm" onClick={onOpen}>Open the construction cycle</Button>
  </div>
}

function StepBody({ project, step, parallel, readOnly }: { project: Project; step: StepId; parallel: boolean; readOnly: boolean }) {
  const def = stepById(step)
  const done = isStepDone(project, step)
  const first = waitingFor(project, step)
  return <div className={cn(parallel && 'rounded-lg border border-slate-200 p-3 sm:p-4')}>
    {parallel && <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><strong className="text-sm text-slate-900">{def.code} · {def.title}</strong><span className="flex items-center gap-2 text-[11px] text-slate-500">{def.team}{done ? <Badge tone="green">Done</Badge> : first && <Badge tone="slate">After {first.code}</Badge>}</span></div>}
    <p className="mb-3 text-xs leading-5 text-slate-600">{def.description}</p>
    {step === 's2' && <div className="mb-4"><AllocationPanel project={project} readOnly={readOnly || done}/></div>}
    {step === 's10' && <div className="mb-4"><SnagPanel project={project} readOnly={readOnly || done}/></div>}
    {step === 's11' && <div className="mb-4"><SnagPanel project={project} only="Customer walkthrough" readOnly={readOnly || done}/></div>}
    {step === 's12a' && <div className="mb-4"><SettlementPanel project={project} readOnly={readOnly || done}/></div>}
    {def.doer === 'finance' && !done ? null
      : done ? <StepSummary project={project} step={step}/>
      : first ? <p className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600"><Lock size={13}/> Opens once {first.code} · {first.title} is done.</p>
      : <StepForm key={`${project.journeyId}-${step}`} project={project} step={step} readOnly={readOnly}/>}
  </div>
}
