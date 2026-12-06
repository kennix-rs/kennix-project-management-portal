import * as Tabs from '@radix-ui/react-tabs'
import { ArrowLeft, Lock, MessageSquarePlus } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { ConstructionTab } from '../components/project/ConstructionTab'
import { ChangesTab, DocumentsTab, MoneyTab, QualityTab } from '../components/project/RegistersTabs'
import { ProjectNav, scrollToSection, type MissingTarget } from '../components/project/nav'
import { StagesTab } from '../components/project/StagesTab'
import { FilesJourney } from '../components/files'
import { Fact, FileName, PhaseStrip, StatusBadge, StatusFields } from '../components/pm'
import { Badge, Button, Card, Field, Progress } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { crmStatus, currentPhase, isReadOnly, moneySummary, percentDone, phaseOpenedAt, plannedCompletion } from '../lib/rules'
import { daysBetween, formatDate, formatINR } from '../lib/utils'
import { projectService } from '../services/projectService'
import type { Project } from '../types'

const TABS = ['overview', 'stages', 'construction', 'quality', 'payments', 'changes', 'documents', 'notes'] as const
type Tab = typeof TABS[number]

export function ProjectDetailPage() {
  const { journeyId } = useParams()
  const { user } = useAuth()
  const { state, projects, users, run } = useData()
  const [params, setParams] = useSearchParams()
  const [comment, setComment] = useState('')
  const project = projects.find(item => item.journeyId === journeyId)
  if (!user || !state) return null
  if (!project) return <Navigate to="/projects" replace/>
  const readOnly = isReadOnly(project)
  const phase = currentPhase(project)
  const fallback: Tab = readOnly ? 'overview' : phase?.id === 'construction' ? 'construction' : 'stages'
  const tab = (TABS as readonly string[]).includes(params.get('tab') ?? '') ? params.get('tab') as Tab : fallback
  const setTab = (value: string) => setParams(value === fallback ? {} : { tab: value }, { replace: true })
  // A “Still needed” link: scroll to its section, switching tabs first if it isn't on screen. The tab
  // change renders in a later transition, so keep trying (every 25 ms, for up to a second) until the section is there.
  const goTo = (target: MissingTarget) => {
    if (scrollToSection(target.section)) return
    setTab(target.tab)
    let tries = 0
    const attempt = () => { if (!scrollToSection(target.section) && ++tries < 40) window.setTimeout(attempt, 25) }
    window.setTimeout(attempt, 0)
  }
  const manager = users.find(item => item.id === project.projectManagerId)?.name ?? project.projectManagerId
  const { owner } = crmStatus(project)

  return <>
    <Link to="/projects" className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800"><ArrowLeft size={14}/> Projects</Link>
    <Card className="mb-5 overflow-hidden">
      <div className="bg-gradient-to-r from-[#10243e] to-[#17395f] p-5 text-white sm:p-6">
        <div className="flex flex-wrap gap-2"><Badge tone="teal">{project.reference}</Badge><StatusBadge project={project}/><Badge tone="slate">{project.handover.packageType}</Badge></div>
        <h1 className="mt-3 text-2xl font-bold">{project.customer.name}</h1>
        <p className="mt-1 text-sm text-slate-300">{project.journeyId} · {project.customer.mobile} · {project.customer.location}, {project.customer.city}</p>
        <dl className="mt-5 grid gap-4 border-t border-white/10 pt-4 text-xs sm:grid-cols-2 lg:grid-cols-4 [&_dd]:text-white [&_dt]:text-slate-400">
          <Fact label="Project manager" value={`${manager}${project.allocation ? '' : ' (to allocate)'}`}/>
          <Fact label="Now" value={phase ? `${phase.label}: ${phase.title.split(':')[0]}` : `Closed ${formatDate(project.closed?.at, false)}`}/>
          <Fact label="Status owner" value={`${owner}${phase ? ` · ${daysBetween(phaseOpenedAt(project))} days in this stage` : ''}`}/>
          <Fact label="From Architecture" value={`${formatDate(project.receivedAt, false)} · ${project.handover.architect}`}/>
        </dl>
        <div className="mt-4"><StatusFields project={project} dark/></div>
      </div>
      <div className="p-4">
        <PhaseStrip project={project}/>
        <div className="mt-3 flex items-center gap-3"><div className="flex-1"><Progress value={percentDone(project)}/></div><span className="text-[11px] font-semibold text-slate-500">{percentDone(project)}% of the flow</span></div>
        {readOnly && <p className="mt-3 flex items-center gap-2 rounded-lg bg-slate-100 p-3 text-xs text-slate-700"><Lock size={14}/>Project closed on {formatDate(project.closed!.at)} by {project.closed!.by}. It is read-only.</p>}
      </div>
    </Card>

    <ProjectNav.Provider value={goTo}><FilesJourney.Provider value={project.journeyId}><Tabs.Root value={tab} onValueChange={setTab}>
      <Tabs.List className="tabs-list" aria-label="Project sections">
        <Tabs.Trigger className="tab-trigger" value="overview">Overview</Tabs.Trigger>
        <Tabs.Trigger className="tab-trigger" value="stages">Stages & approvals</Tabs.Trigger>
        <Tabs.Trigger className="tab-trigger" value="construction">Construction</Tabs.Trigger>
        <Tabs.Trigger className="tab-trigger" value="quality">Quality</Tabs.Trigger>
        <Tabs.Trigger className="tab-trigger" value="payments">Budget & payments</Tabs.Trigger>
        <Tabs.Trigger className="tab-trigger" value="changes">Customer & changes</Tabs.Trigger>
        <Tabs.Trigger className="tab-trigger" value="documents">Documents</Tabs.Trigger>
        <Tabs.Trigger className="tab-trigger" value="notes">Notes & activity ({project.comments.length})</Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="overview" className="tab-content"><Overview project={project}/></Tabs.Content>
      <Tabs.Content value="stages" className="tab-content"><StagesTab key={`${project.journeyId}-${phase?.id ?? 'done'}`} project={project} readOnly={readOnly} focusCurrent={params.get('tab') === 'stages'} onOpenTab={setTab}/></Tabs.Content>
      <Tabs.Content value="construction" className="tab-content"><ConstructionTab key={project.journeyId} project={project} readOnly={readOnly}/></Tabs.Content>
      <Tabs.Content value="quality" className="tab-content"><QualityTab project={project} readOnly={readOnly}/></Tabs.Content>
      <Tabs.Content value="payments" className="tab-content"><MoneyTab project={project}/></Tabs.Content>
      <Tabs.Content value="changes" className="tab-content"><ChangesTab project={project} readOnly={readOnly}/></Tabs.Content>
      <Tabs.Content value="documents" className="tab-content"><DocumentsTab project={project}/></Tabs.Content>
      <Tabs.Content value="notes" className="tab-content">
        <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
          <Card>
            <div className="section-title"><div><h2>Team notes</h2><p>Project Management and Quality team, oldest first</p></div></div>
            <div className="timeline p-5">{project.comments.map(entry => <div key={entry.id} className="timeline-item">
              <div className="flex flex-wrap items-center gap-2 text-[11px]"><strong className="text-slate-800">{entry.author}</strong><span className="text-slate-400">{formatDate(entry.createdAt)}</span></div>
              <p className="mt-1 text-sm text-slate-700">{entry.text}</p>
            </div>)}</div>
            {!readOnly && <div className="border-t border-slate-100 p-4">
              <Field label="Add a note"><textarea value={comment} onChange={event => setComment(event.target.value)} placeholder="For the team: decisions, follow-ups, what the customer or contractor said"/></Field>
              <Button className="mt-3" variant="secondary" onClick={async () => { if (await run(() => projectService.addComment(project.journeyId, comment, user), 'Note added')) setComment('') }}><MessageSquarePlus size={15}/> Add note</Button>
            </div>}
          </Card>
          <Card><div className="section-title"><div><h2>Activity</h2><p>Every change, newest first</p></div></div><div className="timeline p-5">{project.activities.map(item => <div key={item.id} className="timeline-item"><strong className="text-xs text-slate-900">{item.type}</strong><p className="mt-0.5 text-xs text-slate-600">{item.description}</p><span className="text-[10px] text-slate-400">{item.actor} · {formatDate(item.createdAt)}</span></div>)}</div></Card>
        </div>
      </Tabs.Content>
    </Tabs.Root></FilesJourney.Provider></ProjectNav.Provider>
  </>
}

function Overview({ project }: { project: Project }) {
  const h = project.handover
  const money = moneySummary(project)
  const completion = plannedCompletion(project)
  return <div className="grid gap-5 lg:grid-cols-2">
    <div className="space-y-5">
      <Card className="p-5">
        <h2 className="text-sm font-bold text-slate-900">Handover from Architecture & CRM</h2>
        <p className="mt-1 text-xs text-slate-500">Joint handover meeting {formatDate(h.meetingAt)} with {h.architect} (architect), {h.contractor} (contractor) and {h.projectManager} (project manager)</p>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <Fact label="Final quotation" value={`${h.finalQuotation.number} · ${formatINR(h.finalQuotation.amount)}`}/>
          <Fact label="Tri-party agreement" value={`${h.agreement.number} · signed ${formatDate(h.agreement.signedOn, false)}`}/>
          <Fact label="Building permit" value={`${h.approvals.permit} · ${h.approvals.authority} · ${formatDate(h.approvals.approvedOn, false)}`}/>
          <Fact label="Initial payment (20%)" value={`${formatINR(h.initialPayment.received)} of ${formatINR(h.initialPayment.due)} (token ${formatINR(h.initialPayment.token)})`}/>
          <Fact label="GFC drawings · BOQ" value={<><FileName name={h.approvals.gfcFileName}/> · <FileName name={h.boqFileName}/></>}/>
          <Fact label="Sales" value={h.salesOwner}/>
          <div className="sm:col-span-2"><Fact label="Notes" value={h.notes}/></div>
        </dl>
      </Card>
      <Card className="p-5">
        <h2 className="text-sm font-bold text-slate-900">Building</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <Fact label="Property type" value={h.propertyType}/><Fact label="Package" value={h.packageType}/>
          <Fact label="Plot size" value={h.plotSize}/><Fact label="Built-up area · floors" value={`${h.builtUpArea} · ${h.floors}`}/>
          <Fact label="Planned completion" value={completion ? formatDate(completion, false) : 'At stage 3A'}/>
          <Fact label="Contract value" value={`${formatINR(money.contractValue)} · ${formatINR(money.balance)} to receive`}/>
        </dl>
      </Card>
    </div>
    <div className="space-y-5">
      <Card className="p-5">
        <h2 className="text-sm font-bold text-slate-900">Customer</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <Fact label="Mobile" value={project.customer.mobile}/><Fact label="Email" value={project.customer.email}/>
          <div className="sm:col-span-2"><Fact label="Site address" value={`${project.customer.location}, ${project.customer.city}, ${project.customer.state} ${project.customer.pincode}`}/></div>
          <Fact label="Updates" value={project.steps.s2?.data.customerUpdates ?? 'Agreed at the kickoff'}/>
          <Fact label="Last contact" value={project.communications.length ? formatDate([...project.communications].sort((a, b) => b.at.localeCompare(a.at))[0].at, false) : '—'}/>
        </dl>
      </Card>
      <Card className="p-5">
        <h2 className="text-sm font-bold text-slate-900">Parallel status fields</h2>
        <p className="mt-1 text-xs text-slate-500">Construction progress, quality inspection, payment status, customer approvals and escalations can happen at the same time, so each has its own field.</p>
        <div className="mt-4"><StatusFields project={project}/></div>
      </Card>
    </div>
  </div>
}
