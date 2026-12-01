import { ChevronRight, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { StatusBadge } from '../components/pm'
import { Card, EmptyState, PageHeader, Progress } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { CRM_STATUSES } from '../lib/checklists'
import { crmStatus, currentPhase, moneySummary, percentDone, PIPELINE_GROUPS, statusFields } from '../lib/rules'
import { cn, formatDate } from '../lib/utils'
import type { Project } from '../types'

const VIEWS = [
  { key: 'active', label: 'Active', test: (project: Project) => !project.closed },
  { key: 'construction', label: 'Under construction', test: (project: Project) => currentPhase(project)?.id === 'construction' },
  { key: 'ncr', label: 'Open NCRs', test: (project: Project) => project.ncrs.some(ncr => !ncr.closed) },
  { key: 'payment', label: 'Payment pending', test: (project: Project) => moneySummary(project).pendingAmount > 0 },
  { key: 'closed', label: 'Closed', test: (project: Project) => !!project.closed },
  { key: 'all', label: 'All', test: () => true },
] as const

export function ProjectsPage() {
  const { user } = useAuth()
  const { projects, users } = useData()
  const [params, setParams] = useSearchParams()
  const view = VIEWS.find(item => item.key === params.get('view')) ?? VIEWS[0]
  const status = params.get('status') ?? 'All'
  const group = params.get('group') ?? ''
  const manager = params.get('pm') ?? 'All'
  const search = params.get('search') ?? ''
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (!value || value === 'All' || value === 'active') next.delete(key)
    else next.set(key, value)
    if (key === 'status') next.delete('group')
    setParams(next, { replace: true })
  }
  const query = search.trim().toLowerCase()
  const rows = projects.filter(project => view.test(project)
    && (status === 'All' || crmStatus(project).status === status)
    && (!group || currentPhase(project)?.group === group)
    && (manager === 'All' || project.projectManagerId === manager)
    && (!query || [project.journeyId, project.reference, project.customer.name, project.customer.mobile, project.customer.city, project.customer.location].some(value => value.toLowerCase().includes(query))))
  const managerName = (id: string) => users.find(item => item.id === id)?.name ?? id
  const managers = users.filter(item => item.role === 'project_manager')
  const canFilterPm = user!.role !== 'project_manager'

  return <>
    <PageHeader eyebrow="After the Architecture handover" title="Projects" description="Every project follows the KENNIX Project Management Master Process Flow: 14 stages and 4 approval checkpoints, with stages 5 to 8 repeating for every construction stage. Construction, quality, payment, customer approvals and escalations are tracked side by side."/>
    <div className="tabs-list mb-4" role="tablist" aria-label="Project views">
      {VIEWS.map(item => <button key={item.key} role="tab" aria-selected={item.key === view.key} data-state={item.key === view.key ? 'active' : 'inactive'} className="tab-trigger" onClick={() => set('view', item.key)}>
        {item.label} <span className="ml-1 rounded-full bg-slate-100 px-1.5 text-[10px] text-slate-600">{projects.filter(item.test).length}</span>
      </button>)}
    </div>
    <Card className="mb-4 p-4">
      <div className={cn('grid gap-3', canFilterPm ? 'md:grid-cols-[1fr_280px_220px]' : 'md:grid-cols-[1fr_280px]')}>
        <div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16}/><input className="input pl-9!" value={search} onChange={event => set('search', event.target.value)} placeholder="Search customer, project, Journey ID, city…" aria-label="Search projects"/></div>
        <select className="input" aria-label="CRM status" value={status} onChange={event => set('status', event.target.value)}><option value="All">{group || 'Every CRM status'}</option>{CRM_STATUSES.map(item => <option key={item.status}>{item.status}</option>)}</select>
        {canFilterPm && <select className="input" aria-label="Project manager" value={manager} onChange={event => set('pm', event.target.value)}><option value="All">Every project manager</option>{managers.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>}
      </div>
      {group && <p className="mt-2 text-[11px] text-slate-500">Showing {group} ({PIPELINE_GROUPS.indexOf(group as never) + 1} of {PIPELINE_GROUPS.length} pipeline columns). <button type="button" className="font-bold text-teal-700" onClick={() => set('group', '')}>Show all</button></p>}
    </Card>
    <Card>
      <div className="table-wrap"><table className="data-table">
        <thead><tr><th>Customer</th><th>Project</th><th>CRM status</th><th>Construction · quality · payment</th><th>Progress</th><th>Project manager</th><th/></tr></thead>
        <tbody>{rows.map(project => {
          const [construction, quality, payment] = statusFields(project)
          return <tr key={project.journeyId}>
            <td><strong className="block text-slate-800">{project.customer.name}</strong><span className="text-[10px] text-slate-500">{project.customer.location}, {project.customer.city}</span></td>
            <td><Link to={`/projects/${project.journeyId}`}>{project.reference}</Link><span className="mt-0.5 block text-[10px] text-slate-500">{project.journeyId} · received {formatDate(project.receivedAt, false)}</span></td>
            <td><StatusBadge project={project} showOwner/></td>
            <td className="max-w-[260px] text-[11px]"><span className="block">{construction.value}</span><span className="block text-slate-500">{quality.value}</span><span className="block text-slate-500">{payment.value}</span></td>
            <td className="w-32"><Progress value={percentDone(project)}/><span className="mt-1 block text-[10px] text-slate-500">{percentDone(project)}%</span></td>
            <td>{managerName(project.projectManagerId)}{!project.allocation && !project.closed && <span className="block text-[10px] text-amber-700">To allocate</span>}</td>
            <td><Link to={`/projects/${project.journeyId}`} className="btn btn-ghost btn-icon" aria-label={`Open ${project.customer.name}`}><ChevronRight size={16}/></Link></td>
          </tr>
        })}</tbody>
      </table></div>
      {rows.length === 0 && <EmptyState title="No matching projects" description="Change the tab, status or search to see more."/>}
    </Card>
  </>
}
