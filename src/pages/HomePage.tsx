import { AlertOctagon, BadgeIndianRupee, ChevronRight, ClipboardCheck, HardHat, ShieldCheck, Truck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { StatusBadge } from '../components/pm'
import { Card, EmptyState, PageHeader, StatCard } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { approvals, qualityQueue } from '../lib/queues'
import { currentPhase, moneySummary, phaseOpenedAt, PIPELINE_GROUPS } from '../lib/rules'
import { daysBetween, formatDate, formatINR, now } from '../lib/utils'

export function HomePage() {
  const { user } = useAuth()
  const { projects, incoming, users } = useData()
  if (!user) return null
  const active = projects.filter(project => !project.closed)
  const building = active.filter(project => currentPhase(project)?.id === 'construction')
  const queue = qualityQueue(projects)
  const ncrs = active.flatMap(project => project.ncrs.filter(ncr => !ncr.closed))
  const pendingPay = active.map(project => moneySummary(project).pendingAmount).reduce((total, amount) => total + amount, 0)
  const pendingCount = active.filter(project => moneySummary(project).pendingAmount > 0).length
  const mine = approvals(user, projects).filter(item => item.yours)
  const byGroup = PIPELINE_GROUPS.map(group => ({ group, count: active.filter(project => currentPhase(project)?.group === group).length }))
  const max = Math.max(1, ...byGroup.map(item => item.count))
  const attention = [...active].sort((a, b) => phaseOpenedAt(a).localeCompare(phaseOpenedAt(b))).slice(0, 8)
  const managerName = (id: string) => users.find(item => item.id === id)?.name ?? id
  const greeting = now().getHours() < 12 ? 'Good morning' : now().getHours() < 17 ? 'Good afternoon' : 'Good evening'
  const title = user.role === 'project_manager' ? 'Your projects' : user.role === 'quality_engineer' ? 'Quality desk' : 'Project management overview'

  return <>
    <PageHeader eyebrow={`${greeting}, ${user.name.split(' ')[0]}`} title={title}
      description={`${active.length} active projects · ${building.length} under construction · ${formatDate(now().toISOString(), false)}`}
      actions={<Link className="btn btn-primary" to={user.role === 'quality_engineer' ? '/quality' : '/projects'}>{user.role === 'quality_engineer' ? <><ShieldCheck size={16}/> Open inspections</> : <><HardHat size={16}/> Open projects</>}</Link>}/>

    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      <Link className="stat-link" to="/projects"><StatCard label="Active projects" value={active.length} detail="From handover to closure" icon={<HardHat size={20}/>} tone="teal"/></Link>
      <Link className="stat-link" to="/projects?view=construction"><StatCard label="Under construction" value={building.length} detail="Stages 5–8, stage by stage" icon={<Truck size={20}/>} tone="navy"/></Link>
      <Link className="stat-link" to="/quality"><StatCard label={user.role === 'quality_engineer' ? 'For you to inspect' : 'Waiting for Quality'} value={queue.length} detail="Inspections, materials, snags" icon={<ShieldCheck size={20}/>} tone="gold"/></Link>
      <Link className="stat-link" to="/projects?view=ncr"><StatCard label="Open NCRs" value={ncrs.length} detail="Non-conformance reports" icon={<AlertOctagon size={20}/>} tone="red"/></Link>
      {user.role === 'quality_engineer'
        ? <Link className="stat-link" to="/approvals"><StatCard label="To sign off" value={mine.length} detail="Checkpoint 3" icon={<ClipboardCheck size={20}/>} tone="teal"/></Link>
        : user.role === 'head'
        ? <Link className="stat-link" to="/approvals"><StatCard label="Your approvals" value={mine.length} detail="Checkpoints, allocations, changes" icon={<ClipboardCheck size={20}/>} tone="teal"/></Link>
        : <Link className="stat-link" to="/projects?view=payment"><StatCard label="Milestone payments pending" value={pendingCount} detail={pendingCount ? `${formatINR(pendingPay)} with Finance` : 'All received'} icon={<BadgeIndianRupee size={20}/>} tone="gold"/></Link>}
    </div>

    <div className="mt-5 grid gap-5 xl:grid-cols-[1.25fr_.75fr]">
      <Card>
        <div className="section-title"><div><h2>Longest in their stage</h2><p>Active projects, oldest stage first</p></div><Link to="/projects" className="text-xs font-bold text-teal-700">All projects</Link></div>
        {attention.length === 0 ? <EmptyState title="No active projects" description="Projects arrive from Architecture after the joint handover meeting."/> : attention.map(project => {
          const phase = currentPhase(project)
          return <Link key={project.journeyId} to={`/projects/${project.journeyId}`} className="metric-row hover:bg-slate-50">
            <div><strong className="block text-sm text-slate-900">{project.customer.name}</strong><span className="mt-0.5 block text-xs text-slate-500">{phase?.label}: {phase?.title.split(':')[0]} · {managerName(project.projectManagerId)}</span></div>
            <span className="hidden text-right text-xs font-semibold text-slate-500 sm:block">{daysBetween(phaseOpenedAt(project))} days</span>
            <span className="hidden md:block"><StatusBadge project={project}/></span>
            <ChevronRight size={16} className="shrink-0 text-slate-400"/>
          </Link>
        })}
      </Card>
      <Card>
        <div className="section-title"><div><h2>Projects by stage</h2><p>{active.length} active</p></div><Link to="/pipeline" className="text-xs font-bold text-teal-700">Open pipeline</Link></div>
        <div className="space-y-2.5 p-4">
          {byGroup.map(({ group, count }) => <Link key={group} to={`/projects?group=${encodeURIComponent(group)}`} className="block rounded-md px-1 py-0.5 hover:bg-slate-50">
            <div className="flex justify-between text-xs"><span className="font-semibold text-slate-700">{group}</span><span className="font-bold text-slate-900">{count}</span></div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal-500" style={{ width: `${(count / max) * 100}%` }}/></div>
          </Link>)}
          <Link to="/projects?view=closed" className="mt-1 flex justify-between rounded-md border-t border-slate-100 px-1 pt-2.5 text-xs hover:bg-slate-50"><span className="font-semibold text-slate-600">Closed</span><span className="font-bold text-slate-900">{projects.length - active.length}</span></Link>
        </div>
      </Card>
    </div>

    {incoming.length > 0 && <Card className="mt-5">
      <div className="section-title"><div><h2>Arriving from Architecture</h2><p>At Architecture stage 14: the joint handover meeting with the architect, the contractor and the project manager comes next</p></div></div>
      <div className="table-wrap"><table className="data-table">
        <thead><tr><th>Customer</th><th>Project</th><th>Architect · contractor</th><th>Final quotation</th><th>Ready since</th></tr></thead>
        <tbody>{incoming.map(item => <tr key={item.journeyId}>
          <td><strong className="block text-slate-800">{item.customer.name}</strong><span className="text-[10px] text-slate-500">{item.customer.location}, {item.customer.city}</span></td>
          <td>{item.reference}<span className="block text-[10px] text-slate-500">{item.journeyId} · {item.packageType}</span></td>
          <td>{item.architect} · {item.contractor}</td>
          <td>{formatINR(item.finalQuotation)}</td>
          <td>{formatDate(item.readySince, false)}<span className="block max-w-[320px] text-[10px] text-slate-500">{item.note}</span></td>
        </tr>)}</tbody>
      </table></div>
    </Card>}

    {user.role === 'quality_engineer' && <Card className="mt-5">
      <div className="section-title"><div><h2>Your quality queue</h2><p>Oldest first</p></div><Link to="/quality" className="text-xs font-bold text-teal-700">All</Link></div>
      {queue.slice(0, 6).map(item => <Link key={`${item.project.journeyId}-${item.title}`} to={`/projects/${item.project.journeyId}?tab=${item.tab}`} className="metric-row hover:bg-slate-50">
        <div><strong className="block text-sm text-slate-900">{item.title}</strong><span className="mt-0.5 block text-xs text-slate-500">{item.project.customer.name} · {item.kind} · {item.detail}</span></div>
        <ChevronRight size={16} className="shrink-0 text-slate-400"/>
      </Link>)}
      {queue.length === 0 && <EmptyState title="Nothing waiting" description="Inspection requests and snag reinspections show here."/>}
    </Card>}
  </>
}
