import { Link } from 'react-router-dom'
import { StatusBadge } from '../components/pm'
import { Badge, PageHeader } from '../components/ui'
import { useData } from '../contexts/DataContext'
import { currentPhase, phaseOpenedAt, PIPELINE_GROUPS, stageLabel } from '../lib/rules'
import { daysBetween } from '../lib/utils'

/** One column per part of the master flow; each card shows the CRM status and the exact stage. */
export function PipelinePage() {
  const { projects, users } = useData()
  const managerName = (id: string) => users.find(item => item.id === id)?.name ?? id
  const active = projects.filter(project => !project.closed)
  return <>
    <PageHeader eyebrow="Pipeline" title="Pipeline by stage" description="Active projects grouped by the part of the master process flow they are in, with their CRM status."/>
    <div className="kanban">
      {PIPELINE_GROUPS.map(group => {
        const items = active.filter(project => currentPhase(project)?.group === group)
        return <section key={group} className="kanban-col" aria-label={group}>
          <header><strong>{group}</strong><Badge tone="teal">{items.length}</Badge></header>
          {items.map(project => <Link key={project.journeyId} to={`/projects/${project.journeyId}`} className="kanban-card">
            <strong className="text-sm text-slate-900">{project.customer.name}</strong>
            <p className="mt-1 text-[11px] text-slate-500">{project.reference} · {project.customer.city}</p>
            <div className="mt-2"><StatusBadge project={project}/></div>
            <p className="mt-2 text-[11px] text-slate-600">{stageLabel(project)}</p>
            <p className="mt-1 text-[10px] font-semibold text-slate-400">{managerName(project.projectManagerId)} · {daysBetween(phaseOpenedAt(project))} days in stage</p>
          </Link>)}
          {items.length === 0 && <p className="p-4 text-center text-[11px] text-slate-400">No projects</p>}
        </section>
      })}
    </div>
  </>
}
