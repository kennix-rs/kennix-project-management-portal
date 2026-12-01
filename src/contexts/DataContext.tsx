import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { visibleProjects } from '../lib/rules'
import { ProjectError, projectService } from '../services/projectService'
import type { IncomingProject, Project, ProjectManagementState, User } from '../types'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'

interface DataValue {
  state: ProjectManagementState | null
  users: User[]
  /** The projects the signed-in user may see. */
  projects: Project[]
  incoming: IncomingProject[]
  refresh: () => Promise<void>
  /** Runs one action, shows its success message or the reason it was refused, then reloads. */
  run: (action: () => Promise<unknown>, success: string) => Promise<boolean>
}
const DataContext = createContext<DataValue | null>(null)

export function DataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { toast } = useToast()
  const [state, setState] = useState<ProjectManagementState | null>(null)
  const [users, setUsers] = useState<User[]>([])
  const refresh = useCallback(async () => {
    const [snapshot, accounts] = await Promise.all([projectService.getState(), projectService.listUsers()])
    setState(snapshot)
    setUsers(accounts)
  }, [])
  useEffect(() => { if (user) void refresh() }, [user, refresh])
  const run = useCallback(async (action: () => Promise<unknown>, success: string) => {
    try {
      await action()
      toast(success)
      return true
    } catch (error) {
      const missing = error instanceof ProjectError ? error.missing : undefined
      toast(error instanceof Error ? error.message : 'Something went wrong', missing?.join(' · '), 'error')
      return false
    } finally {
      await refresh()
    }
  }, [refresh, toast])
  const projects = useMemo(() => (state && user ? visibleProjects(state, user) : []), [state, user])
  // Projects arriving from Architecture are for the Head (who allocates) and the Quality team.
  const incoming = useMemo(() => (state && user && user.role !== 'project_manager' ? state.incoming : []), [state, user])
  const value = useMemo(() => ({ state, users, projects, incoming, refresh, run }), [state, users, projects, incoming, refresh, run])
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const value = useContext(DataContext)
  if (!value) throw new Error('useData must be used within DataProvider')
  return value
}
