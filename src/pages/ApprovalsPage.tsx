import { Link } from 'react-router-dom'
import { Badge, Card, EmptyState, PageHeader } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { approvals } from '../lib/queues'
import { CHECKPOINTS, signerLabel } from '../lib/rules'
import { formatDate } from '../lib/utils'

/** Checkpoint sign-offs, project manager allocations and change decisions. */
export function ApprovalsPage() {
  const { user } = useAuth()
  const { projects, users } = useData()
  if (!user) return null
  const items = approvals(user, projects)
  const managerName = (id: string) => users.find(item => item.id === id)?.name ?? id
  return <>
    <PageHeader eyebrow="Approvals" title="Approvals" description="Checkpoints 1 and 4 are signed off by the Head of Project Management, checkpoint 3 by the Quality Engineer (checkpoint 2 is each construction stage's quality clearance). The Head also allocates project managers and decides changes after the customer agrees."/>
    <Card>
      <div className="table-wrap"><table className="data-table">
        <thead><tr><th>Customer</th><th>Waiting for</th><th>Detail</th><th>Since</th><th>Project manager</th><th>Decides</th><th/></tr></thead>
        <tbody>{items.map(item => <tr key={`${item.project.journeyId}-${item.kind}-${item.title}`}>
          <td><strong className="block text-slate-800">{item.project.customer.name}</strong><span className="text-[10px] text-slate-500">{item.project.reference}</span></td>
          <td><strong className="block text-slate-800">{item.title}</strong>{item.checkpoint && <span className="text-[10px] text-slate-500">{CHECKPOINTS[item.checkpoint].clears}</span>}</td>
          <td className="max-w-[280px]">{item.detail}</td>
          <td>{formatDate(item.since)}</td>
          <td>{managerName(item.project.projectManagerId)}</td>
          <td>{item.yours ? <Badge tone="teal">You</Badge> : <Badge tone="slate">{item.checkpoint ? signerLabel(item.checkpoint).replace('the ', '') : item.kind === 'Change' && !item.detail.startsWith('Customer') ? 'Customer, then Head' : 'Head of Project Management'}</Badge>}</td>
          <td><Link to={`/projects/${item.project.journeyId}?tab=${item.tab}`}>{item.yours ? 'Review' : 'Open'}</Link></td>
        </tr>)}</tbody>
      </table></div>
      {items.length === 0 && <EmptyState title="Nothing waiting" description="Sign-off requests, allocations and change requests show here."/>}
    </Card>
  </>
}
