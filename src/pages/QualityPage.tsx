import { Link } from 'react-router-dom'
import { Badge, Card, EmptyState, PageHeader } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { HOLD_POINTS, QUALITY_LEVELS } from '../lib/checklists'
import { qualityQueue } from '../lib/queues'
import { formatDate } from '../lib/utils'

/** The Quality Engineer's queue (and, for everyone else, what is waiting for Quality). */
export function QualityPage() {
  const { user } = useAuth()
  const { projects } = useData()
  if (!user) return null
  const queue = qualityQueue(projects)
  const ncrs = projects.flatMap(project => project.ncrs.filter(ncr => !ncr.closed).map(ncr => ({ project, ncr })))
  return <>
    <PageHeader eyebrow="Three-level quality control" title="Quality inspections" description={user.role === 'quality_engineer'
      ? 'Your work, oldest first: inspection requests, material inspections, snag reinspections, final inspections, quality plans and checkpoint 3.'
      : 'What is waiting for the Quality Engineer on your projects.'}/>
    <Card>
      <div className="table-wrap"><table className="data-table">
        <thead><tr><th>Customer</th><th>Waiting</th><th>Detail</th><th>Since</th><th/></tr></thead>
        <tbody>{queue.map(item => <tr key={`${item.project.journeyId}-${item.kind}-${item.title}`}>
          <td><strong className="block text-slate-800">{item.project.customer.name}</strong><span className="text-[10px] text-slate-500">{item.project.reference}</span></td>
          <td><Badge tone={item.kind === 'Inspection request' ? 'amber' : item.kind === 'Checkpoint 3' ? 'violet' : 'teal'}>{item.kind}</Badge><span className="mt-1 block font-semibold text-slate-800">{item.title}</span></td>
          <td>{item.detail}</td>
          <td>{formatDate(item.since)}</td>
          <td><Link to={`/projects/${item.project.journeyId}?tab=${item.tab}`}>{user.role === 'quality_engineer' ? 'Inspect' : 'Open'}</Link></td>
        </tr>)}</tbody>
      </table></div>
      {queue.length === 0 && <EmptyState title="Nothing waiting" description="Inspection requests and snag reinspections show here."/>}
    </Card>

    <Card className="mt-5">
      <div className="section-title"><div><h2>Open non-conformance reports</h2><p>With the contractor for rectification, or waiting for reinspection</p></div></div>
      <div className="table-wrap"><table className="data-table">
        <thead><tr><th>Customer</th><th>NCR</th><th>Corrective action</th><th>Rectify by</th><th>Status</th></tr></thead>
        <tbody>{ncrs.map(({ project, ncr }) => <tr key={`${project.journeyId}-${ncr.id}`}>
          <td><strong className="block text-slate-800">{project.customer.name}</strong><span className="text-[10px] text-slate-500">{project.reference}</span></td>
          <td><Link to={`/projects/${project.journeyId}?tab=construction`}>{ncr.id}</Link><span className="block text-[10px] text-slate-500">{ncr.items.join('; ')}</span></td>
          <td>{ncr.correctiveAction}</td><td>{formatDate(ncr.dueOn, false)}</td>
          <td><Badge tone={ncr.rectified ? 'amber' : 'red'}>{ncr.rectified ? 'Awaiting reinspection' : 'With the contractor'}</Badge></td>
        </tr>)}</tbody>
      </table></div>
      {ncrs.length === 0 && <EmptyState title="No open NCRs" description="Failed inspections raise a non-conformance report."/>}
    </Card>

    {/* min-w-0: grid items otherwise grow to their tables' width and overflow on a phone. */}
    <div className="mt-5 grid gap-5 xl:grid-cols-2">
      <Card className="min-w-0">
        <div className="section-title"><div><h2>Three-level quality control system</h2></div></div>
        <div className="overflow-x-auto p-4"><table className="mini-table min-w-[480px]"><thead><tr><th>Level</th><th>Responsible party</th><th>Responsibility</th></tr></thead>
          <tbody>{QUALITY_LEVELS.map(level => <tr key={level.level}><td className="font-semibold">{level.level}</td><td>{level.party}</td><td>{level.responsibility}</td></tr>)}</tbody></table></div>
      </Card>
      <Card className="min-w-0">
        <div className="section-title"><div><h2>KENNIX – Mandatory Quality Hold Points</h2><p>Inspected before the next activity can start</p></div></div>
        <div className="overflow-x-auto p-4"><table className="mini-table min-w-[480px]"><thead><tr><th>Sr. No.</th><th>Construction activity</th><th>Inspection required before</th><th>Checked in</th></tr></thead>
          <tbody>{HOLD_POINTS.map(point => <tr key={point.key}><td>{point.number}</td><td className="font-semibold">{point.label}</td><td>{point.before}</td><td>{point.stage === 's9' ? 'Stage 9' : point.stage.charAt(0).toUpperCase() + point.stage.slice(1)}</td></tr>)}</tbody></table></div>
      </Card>
    </div>
  </>
}
