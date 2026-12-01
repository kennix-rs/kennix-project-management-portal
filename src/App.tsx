import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './app/AppShell'
import { AccessDenied } from './components/ui'
import { useAuth } from './contexts/AuthContext'
import { ApprovalsPage } from './pages/ApprovalsPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { PipelinePage } from './pages/PipelinePage'
import { ProjectDetailPage } from './pages/ProjectDetailPage'
import { ProjectsPage } from './pages/ProjectsPage'
import { QualityPage } from './pages/QualityPage'
import { ProfilePage, TeamPage } from './pages/TeamPages'

function ProtectedLayout() {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace/>
  return <AppShell><Routes>
    <Route path="/home" element={<HomePage/>}/>
    <Route path="/projects" element={<ProjectsPage/>}/>
    <Route path="/projects/:journeyId" element={<ProjectDetailPage/>}/>
    <Route path="/pipeline" element={<PipelinePage/>}/>
    <Route path="/quality" element={<QualityPage/>}/>
    <Route path="/approvals" element={<ApprovalsPage/>}/>
    <Route path="/team" element={user.role === 'head' ? <TeamPage/> : <AccessDenied/>}/>
    <Route path="/settings/profile" element={<ProfilePage/>}/>
    <Route path="*" element={<Navigate to="/home" replace/>}/>
  </Routes></AppShell>
}

export default function App() {
  return <Routes>
    <Route path="/login" element={<LoginPage/>}/>
    <Route path="/*" element={<ProtectedLayout/>}/>
  </Routes>
}
