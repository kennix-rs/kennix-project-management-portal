import { Link } from 'react-router-dom'
import { Avatar, Badge, Card, PageHeader } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { qualityQueue } from '../lib/queues'
import { awaitingSignOff, currentPhase, moneySummary } from '../lib/rules'
import { roleLabel } from '../lib/utils'

/** The Head of Project Management's view of the team's workload. */
export function TeamPage() {
  const { state, users } = useData()
  if (!state) return null
  return <>
    <PageHeader eyebrow="Management" title="Team" description="Projects per project manager, and the Quality Engineer's queue."/>
    <Card><div className="table-wrap"><table className="data-table">
      <thead><tr><th>Person</th><th>Active projects</th><th>Under construction</th><th>Open NCRs</th><th>Payments pending</th><th>Awaiting sign-off</th><th>Closed</th></tr></thead>
      <tbody>{users.map(member => {
        if (member.role === 'quality_engineer') return <tr key={member.id}>
          <td><div className="person"><Avatar name={member.name} size="sm"/><div><strong>{member.name}</strong><span>{roleLabel(member.role)}</span></div></div></td>
          <td colSpan={6}>{qualityQueue(state.projects).length} items in the quality queue · every project</td>
        </tr>
        const projects = state.projects.filter(project => project.projectManagerId === member.id)
        const active = projects.filter(project => !project.closed)
        return <tr key={member.id}>
          <td><div className="person"><Avatar name={member.name} size="sm"/><div><strong>{member.name}</strong><span>{roleLabel(member.role)}</span></div></div></td>
          <td>{member.role === 'head' ? '—' : <Link to={`/projects?pm=${member.id}`}>{active.length}</Link>}</td>
          <td>{active.filter(project => currentPhase(project)?.id === 'construction').length || '—'}</td>
          <td>{active.reduce((total, project) => total + project.ncrs.filter(ncr => !ncr.closed).length, 0) || '—'}</td>
          <td>{active.filter(project => moneySummary(project).pendingAmount > 0).length || '—'}</td>
          <td>{active.filter(project => awaitingSignOff(project)).length ? <Badge tone="amber">{active.filter(project => awaitingSignOff(project)).length}</Badge> : '—'}</td>
          <td>{projects.length - active.length || '—'}</td>
        </tr>
      })}</tbody>
    </table></div></Card>
  </>
}

export function ProfilePage() {
  const { user } = useAuth()
  const { users } = useData()
  if (!user) return null
  const manager = users.find(item => item.id === user.managerId)
  const rows: [string, string][] = [
    ['Email', user.email],
    ['Reports to', manager?.name ?? '—'],
    ['Projects', user.role === 'project_manager' ? 'Those allocated to you' : 'Every project'],
    ['Stages', user.role === 'quality_engineer' ? 'Quality plan (3B), inspections, final inspection (9), snag reinspection' : 'Every stage of your projects'],
    ['Sign off', user.role === 'head' ? 'Checkpoints 1 and 4; allocations; changes' : user.role === 'quality_engineer' ? 'Checkpoint 2 (each construction stage) and checkpoint 3' : 'No (you ask for sign-off)'],
  ]
  return <>
    <PageHeader eyebrow="Account" title="Profile & settings" description="Preview identity and Project Management access."/>
    <div className="grid gap-5 lg:grid-cols-[.7fr_1.3fr]">
      <Card className="p-6 text-center"><Avatar name={user.name} size="lg"/><h2 className="mt-4 text-lg font-bold text-slate-900">{user.name}</h2><p className="mt-1 text-xs text-slate-500">{user.title}</p><Badge tone="teal" className="mt-2">{roleLabel(user.role)}</Badge></Card>
      <Card className="p-6"><h2 className="text-sm font-bold text-slate-900">Access</h2><dl className="mt-4 space-y-3 text-sm">
        {rows.map(([label, value]) => <div key={label} className="flex justify-between gap-3 border-b border-slate-100 pb-3 last:border-0"><dt className="text-slate-500">{label}</dt><dd className="text-right font-semibold text-slate-800">{value}</dd></div>)}
      </dl></Card>
    </div>
  </>
}
