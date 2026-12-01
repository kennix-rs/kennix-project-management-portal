import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { ChevronDown, ClipboardCheck, Columns3, HardHat, Home, LogOut, Menu, Search, Settings, ShieldCheck, Users, X } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { Avatar, Badge, Button } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { approvals, qualityQueue } from '../lib/queues'
import { roleLabel } from '../lib/utils'

const primaryNav = [
  { to: '/home', label: 'Home', icon: Home },
  { to: '/projects', label: 'Projects', icon: HardHat },
  { to: '/pipeline', label: 'Pipeline by stage', icon: Columns3 },
  { to: '/quality', label: 'Quality inspections', icon: ShieldCheck },
  { to: '/approvals', label: 'Approvals', icon: ClipboardCheck },
]

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth()
  const { projects } = useData()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [search, setSearch] = useState('')
  if (!user) return null
  const quality = qualityQueue(projects).length
  const toApprove = approvals(user, projects).filter(item => item.yours).length
  const submitSearch = (event: FormEvent) => {
    event.preventDefault()
    const query = search.trim().toLowerCase()
    if (!query) return
    const project = projects.find(item => [item.journeyId, item.reference].some(value => value.toLowerCase() === query))
    navigate(project ? `/projects/${project.journeyId}` : `/projects?view=all&search=${encodeURIComponent(search.trim())}`)
    setSearch('')
  }
  const link = ({ isActive }: { isActive: boolean }) => (isActive ? 'active' : '')
  const count = (value: number, tone: string) => value > 0 && <span className={`ml-auto rounded-full px-1.5 text-[10px] font-bold text-white ${tone}`}>{value}</span>
  const nav = <>
    <div className="brand"><div className="brand-mark"><img src="/kennix-mark.png" alt=""/></div><div><strong>KENNIX</strong><span>Quality &amp; Project Management</span></div></div>
    <nav className="side-nav" aria-label="Primary navigation">
      {primaryNav.map(item => <NavLink key={item.to} to={item.to} onClick={() => setMobileOpen(false)} className={link}>
        <item.icon size={18}/><span>{item.label}</span>
        {item.to === '/quality' && count(quality, 'bg-teal-600')}
        {item.to === '/approvals' && count(toApprove, 'bg-amber-500')}
      </NavLink>)}
      {user.role === 'head' && <><p className="nav-label">Management</p><NavLink to="/team" onClick={() => setMobileOpen(false)} className={link}><Users size={18}/><span>Team</span></NavLink></>}
      <p className="nav-label">Account</p>
      <NavLink to="/settings/profile" onClick={() => setMobileOpen(false)} className={link}><Settings size={18}/><span>Profile & settings</span></NavLink>
    </nav>
    <div className="sidebar-help"><HardHat size={18}/><div><strong>Architecture → Project Management → Customer</strong><span>Construction · Quality · Handover · Warranty</span></div></div>
  </>
  return <div className="app-shell">
    <aside className="sidebar">{nav}</aside>
    {mobileOpen && <div className="mobile-nav"><button className="mobile-nav-close" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X/></button>{nav}</div>}
    <div className="app-main">
      <header className="topbar">
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu/></Button>
        <form className="global-search" onSubmit={submitSearch}><Search size={18}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search Journey ID, project, customer…" aria-label="Global search"/></form>
        <div className="top-actions">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className="user-trigger"><Avatar name={user.name} size="sm"/><span className="user-meta"><strong>{user.name}</strong><small>{user.title}</small></span><ChevronDown size={15}/></DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className="dropdown-content w-64" align="end" sideOffset={8}>
                <div className="px-3 py-2"><p className="text-sm font-semibold text-slate-900">{user.name}</p><p className="text-xs text-slate-500">{user.email}</p><Badge tone="teal" className="mt-2">{roleLabel(user.role)}</Badge></div>
                <DropdownMenu.Separator className="my-1 h-px bg-slate-100"/>
                <DropdownMenu.Item className="dropdown-item" onSelect={() => navigate('/settings/profile')}><Settings size={16}/> Profile & settings</DropdownMenu.Item>
                <DropdownMenu.Item className="dropdown-item text-red-600" onSelect={() => { logout(); navigate('/login') }}><LogOut size={16}/> Sign out</DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </header>
      <main className="content">{children}</main>
    </div>
  </div>
}
