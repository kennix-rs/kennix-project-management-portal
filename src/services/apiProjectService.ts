/**
 * ApiProjectManagementService: the same methods as LocalProjectManagementService, backed by the
 * KENNIX backend (kennix-rs/kennix-backend, `/api/v1/project-management/`). The backend keeps each
 * project in this portal's own `Project` shape and enforces the same rules with the same messages,
 * so the screens don't change. Architecture's stage 14 opens the project; projects still at that
 * stage come back as `incoming`.
 */
import { previewUsers } from '../data/fixtures'
import type {
  Answer, ChangeRequest, CommunicationMode, ConstructionStageId, Priority, ProjectManagementState, ReportType, ServiceCategory, SignedCheckpointId, StepId, User,
} from '../types'
import { ProjectError } from './errors'

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || 'http://localhost:8000/api/v1'
export const TOKEN_KEY = 'kennix.project-management.tokens.v1'
const AUTH_KEY = 'kennix.project-management.auth.v1'

export interface InspectionRequestInput { workCompletedOn: string; internalQcBy: string; internalQcNotes: string; photos: string }
export interface InspectionResultInput {
  answers: Record<string, { answer?: Answer; comment?: string }>
  consultant: string
  testReports: string
  correctiveAction: string
  dueOn: string
}
export interface SnagInput { issue: string; location: string; priority: Priority; owner: string; targetDate: string; beforePhoto: string; checklistItem: string }
export interface ChangeInput { type: ChangeRequest['type']; requestedBy: ChangeRequest['requestedBy']; description: string; reason: string; costImpact: number; timeImpactDays: number }
export interface ReportInput { type: ReportType; date: string; stage: ConstructionStageId | ''; workDone: string; manpower: number; issues: string; photos: string; sharedWithCustomer: boolean }
export interface MaterialInput { material: string; specification: string; quantity: string; supplier: string; deliveredOn: string }
export interface TestInput { test: string; stage: ConstructionStageId | ''; sampledOn: string; lab: string; result: 'Pass' | 'Fail'; report: string; notes: string }
export interface RiskInput { risk: string; impact: Priority; likelihood: Priority; mitigation: string; owner: string }
export interface ServiceRequestInput { reportedOn: string; issue: string; location: string; category: ServiceCategory; priority: Priority }
export interface PaymentInput { amount: number; reference: string; paidAt: string }

interface Tokens { access: string; refresh: string }
interface ApiMembership { department: { code: string }; role: { code: string }; title: string; manager: { userId: string } | null }
interface ApiSession { user: { id: string; email: string; name: string; initials: string }; memberships: ApiMembership[] }

/** Executive → Project Manager, Senior Executive → Quality Engineer, Manager → Head of Project Management. */
const PORTAL_ROLE: Record<string, User['role']> = {
  executive: 'project_manager', senior_executive: 'quality_engineer', team_lead: 'project_manager', manager: 'head', admin: 'head',
}

function readTokens(): Tokens | null {
  try { return JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null') as Tokens | null } catch { return null }
}
function writeTokens(tokens: Tokens | null) {
  if (tokens) localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens))
  else localStorage.removeItem(TOKEN_KEY)
}

function endSession() {
  writeTokens(null)
  localStorage.removeItem(AUTH_KEY)
  if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) window.location.assign('/login')
}

async function refreshTokens(): Promise<boolean> {
  const tokens = readTokens()
  if (!tokens) return false
  const response = await fetch(`${API_URL}/auth/token/refresh/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh: tokens.refresh }),
  })
  if (!response.ok) return false
  const body = await response.json() as { access: string; refresh?: string }
  writeTokens({ access: body.access, refresh: body.refresh ?? tokens.refresh })
  return true
}

async function request<T>(method: string, path: string, body?: unknown, retry = true): Promise<T> {
  const tokens = readTokens()
  let response: Response
  try {
    const form = body instanceof FormData
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: { ...(form ? {} : { 'Content-Type': 'application/json' }), ...(tokens ? { Authorization: `Bearer ${tokens.access}` } : {}) },
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    })
  } catch {
    throw new ProjectError('Could not reach KENNIX. Check your connection and try again.')
  }
  if (response.status === 401) {
    if (retry && tokens && await refreshTokens()) return request<T>(method, path, body, false)
    endSession()
    throw new ProjectError('Your session has ended. Sign in again.')
  }
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => ({})) as Record<string, unknown>
  if (!response.ok) throw new ProjectError(String(data.message ?? 'Something went wrong. Try again.'), data.missing as string[] | undefined)
  return data as T
}

const project = (journeyId: string, action = '') => `/project-management/projects/${encodeURIComponent(journeyId)}/${action}`
const post = (journeyId: string, action: string, body: unknown = {}) => request('POST', project(journeyId, action), body)

export class ApiProjectManagementService {
  /** Uploads a file for the journey (kept privately on the server) and returns its reference. */
  async uploadFile(journeyId: string, file: File): Promise<string> {
    const form = new FormData()
    form.append('journeyId', journeyId)
    form.append('file', file)
    return (await request<{ ref: string }>('POST', '/files/', form)).ref
  }

  /** A link that opens an uploaded file for the next five minutes. */
  async fileLink(fileId: string): Promise<string> {
    return (await request<{ url: string }>('GET', `/files/${encodeURIComponent(fileId)}/link/`)).url
  }

  async getState(): Promise<ProjectManagementState> {
    const body = await request<ProjectManagementState & { users: User[] }>('GET', '/project-management/state/')
    return { projects: body.projects, incoming: body.incoming }
  }

  async listUsers(): Promise<User[]> {
    // The sign-in page lists the demo accounts before anyone is signed in.
    if (!readTokens()) return structuredClone(previewUsers)
    return request<User[]>('GET', '/project-management/members/')
  }

  async login(email: string, password: string): Promise<User | null> {
    const response = await fetch(`${API_URL}/auth/token/`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), password }),
    }).catch(() => null)
    if (!response?.ok) return null
    const body = await response.json() as Tokens & ApiSession
    const membership = body.memberships.find(item => item.department.code === 'projects')
    if (!membership) return null
    writeTokens({ access: body.access, refresh: body.refresh })
    return {
      id: body.user.id, name: body.user.name, email: body.user.email, initials: body.user.initials,
      role: PORTAL_ROLE[membership.role.code] ?? 'project_manager', title: membership.title,
      ...(membership.manager ? { managerId: membership.manager.userId } : {}),
    }
  }

  async logout() {
    const tokens = readTokens()
    if (tokens) await request('POST', '/auth/logout/', { refresh: tokens.refresh }, false).catch(() => undefined)
    writeTokens(null)
  }

  /** The demo data lives on the backend; nothing to reset in the browser. */
  reset() {}

  // The actor is the signed-in user on the backend; the parameter keeps the local service's signature.

  async saveStep(journeyId: string, step: StepId, data: Record<string, string>, actor: User) { void actor; await request('PUT', project(journeyId, `steps/${step}/`), { data }) }
  async completeStep(journeyId: string, step: StepId, data: Record<string, string>, actor: User) { void actor; await post(journeyId, `steps/${step}/complete/`, { data }) }
  async allocate(journeyId: string, projectManagerId: string, note: string, actor: User) { void actor; await post(journeyId, 'allocate/', { projectManagerId, note }) }

  async requestSignOff(journeyId: string, checkpoint: SignedCheckpointId, note: string, actor: User) { void actor; await post(journeyId, `checkpoints/${checkpoint}/request/`, { note }) }
  async signOff(journeyId: string, checkpoint: SignedCheckpointId, note: string, actor: User) { void actor; await post(journeyId, `checkpoints/${checkpoint}/sign-off/`, { note }) }
  async sendBack(journeyId: string, checkpoint: SignedCheckpointId, reason: string, actor: User) { void actor; await post(journeyId, `checkpoints/${checkpoint}/send-back/`, { reason }) }

  async startConstruction(journeyId: string, startedOn: string, actor: User) { void actor; await post(journeyId, 'construction/start/', { startedOn }) }
  async startStage(journeyId: string, stage: ConstructionStageId, startedOn: string, actor: User) { void actor; await post(journeyId, `construction/${stage}/start/`, { startedOn }) }
  async recordWorks(journeyId: string, stage: ConstructionStageId, works: Record<string, string>, actor: User) { void actor; await post(journeyId, `construction/${stage}/works/`, { works }) }
  async raiseInspection(journeyId: string, stage: ConstructionStageId, input: InspectionRequestInput, actor: User) { void actor; await post(journeyId, `construction/${stage}/inspections/`, input) }
  async recordInspection(journeyId: string, stage: ConstructionStageId, input: InspectionResultInput, actor: User) { void actor; await post(journeyId, `construction/${stage}/inspections/result/`, input) }
  async rectifyNcr(journeyId: string, ncrId: string, input: { notes: string; photos: string }, actor: User) { void actor; await post(journeyId, `ncrs/${ncrId}/rectify/`, input) }
  async recommendMilestone(journeyId: string, stage: ConstructionStageId, note: string, actor: User) { void actor; await post(journeyId, `construction/${stage}/milestone/recommend/`, { note }) }
  async recordMilestonePayment(journeyId: string, stage: ConstructionStageId, input: { reference: string; paidAt: string }, actor: User) { void actor; await post(journeyId, `construction/${stage}/milestone/payment/`, input) }

  async addReport(journeyId: string, input: ReportInput, actor: User) { void actor; await post(journeyId, 'reports/', input) }
  async raiseMaterial(journeyId: string, input: MaterialInput, actor: User) { void actor; await post(journeyId, 'materials/', input) }
  async decideMaterial(journeyId: string, materialId: string, input: { status: 'Approved' | 'Rejected'; note: string; testReport: string }, actor: User) { void actor; await post(journeyId, `materials/${materialId}/decide/`, input) }
  async addTest(journeyId: string, input: TestInput, actor: User) { void actor; await post(journeyId, 'tests/', input) }
  async addSafety(journeyId: string, input: { observation: string; severity: Priority; raisedOn: string }, actor: User) { void actor; await post(journeyId, 'safety/', input) }
  async closeSafety(journeyId: string, id: string, action: string, actor: User) { void actor; await post(journeyId, `safety/${id}/close/`, { action }) }
  async addCommunication(journeyId: string, input: { at: string; mode: CommunicationMode; summary: string }, actor: User) { void actor; await post(journeyId, 'communications/', input) }
  async raiseChange(journeyId: string, input: ChangeInput, actor: User) { void actor; await post(journeyId, 'changes/', input) }
  async recordChangeApproval(journeyId: string, changeId: string, input: { at: string; mode: CommunicationMode }, actor: User) { void actor; await post(journeyId, `changes/${changeId}/customer-approval/`, input) }
  async decideChange(journeyId: string, changeId: string, input: { status: 'Approved' | 'Rejected'; note: string }, actor: User) { void actor; await post(journeyId, `changes/${changeId}/decide/`, input) }
  async raiseEscalation(journeyId: string, input: { raisedOn: string; raisedBy: string; issue: string; priority: Priority }, actor: User) { void actor; await post(journeyId, 'escalations/', input) }
  async resolveEscalation(journeyId: string, id: string, resolution: string, actor: User) { void actor; await post(journeyId, `escalations/${id}/resolve/`, { resolution }) }
  async addRisk(journeyId: string, input: RiskInput, actor: User) { void actor; await post(journeyId, 'risks/', input) }
  async closeRisk(journeyId: string, id: string, actor: User) { void actor; await post(journeyId, `risks/${id}/close/`) }

  async addSnag(journeyId: string, input: SnagInput, actor: User) { void actor; await post(journeyId, 'snags/', input) }
  async startSnag(journeyId: string, id: string, actor: User) { void actor; await post(journeyId, `snags/${id}/start/`) }
  async rectifySnag(journeyId: string, id: string, input: { afterPhoto: string; notes: string }, actor: User) { void actor; await post(journeyId, `snags/${id}/rectify/`, input) }
  async reinspectSnag(journeyId: string, id: string, input: { passed: boolean; evidence: string; note: string }, actor: User) { void actor; await post(journeyId, `snags/${id}/reinspect/`, input) }

  async recordSettlement(journeyId: string, input: PaymentInput, actor: User) { void actor; await post(journeyId, 'settlements/', input) }
  async startWarranty(journeyId: string, input: { contact: string; register: string }, actor: User) { void actor; await post(journeyId, 'warranty/', input) }
  async addServiceRequest(journeyId: string, input: ServiceRequestInput, actor: User) { void actor; await post(journeyId, 'service-requests/', input) }
  async updateServiceRequest(journeyId: string, id: string, input: { status: 'In progress' | 'Closed'; notes: string }, actor: User) { void actor; await post(journeyId, `service-requests/${id}/`, input) }
  async closeProject(journeyId: string, notes: string, actor: User) { void actor; await post(journeyId, 'close/', { notes }) }
  async addComment(journeyId: string, text: string, actor: User) { void actor; await post(journeyId, 'comments/', { text }) }
}
