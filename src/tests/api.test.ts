import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiProjectManagementService, TOKEN_KEY } from '../services/apiProjectService'
import { ProjectError } from '../services/errors'
import type { User } from '../types'

const actor: User = { id: 'u-1', name: 'Rajat Khurana', email: 'rajat.khurana@kennix.in', role: 'project_manager', title: 'Project Manager', initials: 'RK' }

type Call = { url: string; method: string; body: Record<string, unknown> | null; auth: string | null }
let calls: Call[] = []
let replies: Record<string, { status: number; body?: unknown }> = {}

const signIn = () => localStorage.setItem(TOKEN_KEY, JSON.stringify({ access: 'access-1', refresh: 'refresh-1' }))

beforeEach(() => {
  calls = []
  localStorage.clear()
  replies = {
    'GET /project-management/state/': { status: 200, body: { projects: [{ journeyId: 'KX-2026-000139' }], incoming: [{ journeyId: 'KX-2026-000147' }], users: [actor] } },
  }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const path = url.split('/api/v1')[1]
    const method = init.method ?? 'GET'
    const headers = (init.headers ?? {}) as Record<string, string>
    calls.push({ url: path, method, body: init.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null, auth: headers.Authorization ?? null })
    const answer = replies[`${method} ${path}`] ?? { status: 200, body: {} }
    return new Response(answer.status === 204 ? null : JSON.stringify(answer.body ?? {}), { status: answer.status, headers: { 'Content-Type': 'application/json' } })
  }))
})
afterEach(() => vi.unstubAllGlobals())

describe('Project Management on the backend', () => {
  it('signs in Project Management members only and maps their role', async () => {
    const service = new ApiProjectManagementService()
    const session = (code: string, role: string) => ({ status: 200, body: {
      access: 'a', refresh: 'r', user: { id: 'u-9', email: 'x@kennix.in', name: 'X', initials: 'X' },
      memberships: [{ department: { code }, role: { code: role }, title: 'T', manager: null }],
    } })
    replies['POST /auth/token/'] = session('projects', 'senior_executive')
    expect(await service.login('anjali.rao@kennix.in', 'pw')).toMatchObject({ role: 'quality_engineer' })
    replies['POST /auth/token/'] = session('projects', 'manager')
    expect(await service.login('deepak.joshi@kennix.in', 'pw')).toMatchObject({ role: 'head' })
    replies['POST /auth/token/'] = session('projects', 'executive')
    expect(await service.login('rajat.khurana@kennix.in', 'pw')).toMatchObject({ role: 'project_manager' })
    replies['POST /auth/token/'] = session('architecture', 'executive')
    expect(await service.login('nikhil.bose@kennix.in', 'pw')).toBeNull()
  })

  it('loads the projects and the incoming list with the access token', async () => {
    signIn()
    const state = await new ApiProjectManagementService().getState()
    expect(state.projects[0].journeyId).toBe('KX-2026-000139')
    expect(state.incoming[0].journeyId).toBe('KX-2026-000147')
    expect(calls[0]).toMatchObject({ method: 'GET', url: '/project-management/state/', auth: 'Bearer access-1' })
  })

  it('sends each action to its endpoint with the portal’s values', async () => {
    signIn()
    const service = new ApiProjectManagementService()
    await service.saveStep('KX-2026-000139', 's1', { H1: 'Yes', H1_note: '' }, actor)
    await service.recordInspection('KX-2025-000452', 'foundation', { answers: { HP1: { answer: 'Yes' } }, consultant: '', testReports: '', correctiveAction: '', dueOn: '' }, actor)
    await service.reinspectSnag('KX-2025-000371', 'SN-001', { passed: true, evidence: 'e.jpg', note: '' }, actor)
    await service.updateServiceRequest('KX-2024-000527', 'SR-002', { status: 'Closed', notes: 'Fixed' }, actor)
    expect(calls.map(call => `${call.method} ${call.url}`)).toEqual([
      'PUT /project-management/projects/KX-2026-000139/steps/s1/',
      'POST /project-management/projects/KX-2025-000452/construction/foundation/inspections/result/',
      'POST /project-management/projects/KX-2025-000371/snags/SN-001/reinspect/',
      'POST /project-management/projects/KX-2024-000527/service-requests/SR-002/',
    ])
    expect(calls[0].body).toEqual({ data: { H1: 'Yes', H1_note: '' } })
    expect(calls[1].body).toMatchObject({ answers: { HP1: { answer: 'Yes' } } })
  })

  it('shows the backend’s reason and what is missing when an action is refused', async () => {
    signIn()
    replies['POST /project-management/projects/KX-2026-000139/steps/s1/complete/'] = { status: 400, body: { code: 'refused', message: 'Stage 1 needs a few more details', missing: ['Verified on'] } }
    const failure = await new ApiProjectManagementService().completeStep('KX-2026-000139', 's1', {}, actor).catch(error => error)
    expect(failure).toBeInstanceOf(ProjectError)
    expect(failure).toMatchObject({ message: 'Stage 1 needs a few more details', missing: ['Verified on'] })
  })
})
