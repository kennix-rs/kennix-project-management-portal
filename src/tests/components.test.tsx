import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../App'
import { AUTH_KEY, AuthProvider } from '../contexts/AuthContext'
import { DataProvider } from '../contexts/DataContext'
import { ToastProvider } from '../contexts/ToastContext'
import { createInitialState, previewUsers } from '../data/fixtures'
import { STORAGE_KEY } from '../services/projectService'
import type { Project } from '../types'

function renderAt(path: string, userId?: string) {
  localStorage.clear()
  if (userId) localStorage.setItem(AUTH_KEY, JSON.stringify(previewUsers.find(user => user.id === userId)))
  return render(<MemoryRouter initialEntries={[path]}><AuthProvider><ToastProvider><DataProvider><App/></DataProvider></ToastProvider></AuthProvider></MemoryRouter>)
}

/** Opens a page on the demo data with one project changed first. */
function renderWithProject(path: string, userId: string, journeyId: string, change: (project: Project) => void) {
  const state = createInitialState()
  change(state.projects.find(project => project.journeyId === journeyId)!)
  localStorage.clear()
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  localStorage.setItem(AUTH_KEY, JSON.stringify(previewUsers.find(user => user.id === userId)))
  return render(<MemoryRouter initialEntries={[path]}><AuthProvider><ToastProvider><DataProvider><App/></DataProvider></ToastProvider></AuthProvider></MemoryRouter>)
}

beforeEach(() => localStorage.clear())

describe('Project Management portal', () => {
  it('shows an empty sign-in form with no preview accounts', () => {
    renderAt('/login')
    expect(screen.getByText('Sign in to your Kennix project management workspace.')).toBeInTheDocument()
    for (const user of previewUsers) expect(screen.queryByText(user.name)).not.toBeInTheDocument()
    expect(screen.queryByText(/Preview accounts|Preview@123/)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/Work email/)).toHaveValue('')
  })

  it('shows a project manager’s tiles on the home page', async () => {
    renderAt('/home', 'pm-rajat')
    const tile = async (label: string) => (await screen.findByText(label)).closest('a')!
    // Rajat: 9 active (Usha Pillai is closed), Neelam Arya and Ritika Jain under construction,
    // and three items for Quality (Neelam's inspection, Priyanka Goel's ITP, Kiran Bhatt's final inspection).
    expect(within(await tile('Active projects')).getByText('9')).toBeInTheDocument()
    expect(within(await tile('Under construction')).getByText('2')).toBeInTheDocument()
    expect(within(await tile('Waiting for Quality')).getByText('3')).toBeInTheDocument()
    // Ritika Jain's waterproofing payment and Harjit Walia's final settlement are with Finance.
    expect(within(await tile('Waiting for Finance')).getByText('2')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Your projects' })).toBeInTheDocument()
    expect(screen.queryByText('Arriving from Architecture')).not.toBeInTheDocument()
  })

  it('shows the Head the project arriving from Architecture', async () => {
    renderAt('/home', 'pm-deepak')
    expect(await screen.findByText('Arriving from Architecture')).toBeInTheDocument()
    expect(screen.getByText('Devinder Grewal')).toBeInTheDocument()
  })

  it('opens Sunita Rana (from Architecture) on stage 1, the handover checklist', async () => {
    renderAt('/projects/KX-2026-000139', 'pm-rajat')
    expect(await screen.findByRole('heading', { name: 'Sunita Rana' })).toBeInTheDocument()
    expect(screen.getAllByText('Documentation Verification In Progress').length).toBeGreaterThan(0)
    const stage1 = screen.getByRole('region', { name: 'Stage 1: Project Handover from Architecture & CRM' })
    expect(within(stage1).getByText('In progress')).toBeInTheDocument()
    expect(within(stage1).getAllByText('Architecture to Project Management Handover Checklist').length).toBe(2)
    expect(within(stage1).getByRole('radiogroup', { name: 'Bill of quantities (BOQ)' })).toBeInTheDocument()
    expect(within(stage1).getByRole('button', { name: /Mark stage 1 done/ })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: /^Checkpoint 1:/ })).getByText('Locked')).toBeInTheDocument()
  })

  it('lets the Quality Engineer clear a construction stage with the hold points answered', async () => {
    // Neelam Arya (437): structural work waiting for inspection (hold points 4 and 5).
    renderAt('/projects/KX-2025-000437?tab=construction', 'qe-anjali')
    const stage = await screen.findByRole('region', { name: 'Construction stage: Structural Work' })
    expect(within(stage).getAllByText('Hold point 4: Column Reinforcement')[0]).toBeInTheDocument()
    expect(within(stage).getAllByText('Hold point 5: Beam and Slab Reinforcement')[0]).toBeInTheDocument()
    expect(within(stage).getByText(/Still needed \(14\)/)).toBeInTheDocument()
    // Item 17: the contractor’s works come first; the project manager recorded all seven.
    expect(within(stage).getByText('7 of 7 done')).toBeInTheDocument()
    expect(within(stage).getAllByText('Columns cast and cured')[0]).toBeInTheDocument()
    for (const radio of within(stage).getAllByRole('radio', { name: 'Yes' })) fireEvent.click(radio)
    fireEvent.click(within(stage).getByRole('button', { name: /Issue quality clearance/ }))
    // The clearance requests the customer's payment; Finance collects it (CRM corrections 2).
    await waitFor(() => expect(screen.getAllByText('Milestone Payment Pending').length).toBeGreaterThan(0))
    const cleared = screen.getByRole('region', { name: 'Construction stage: Structural Work' })
    expect(within(cleared).getByText('Payment with Finance')).toBeInTheDocument()
    expect(within(cleared).getByText('Cleared')).toBeInTheDocument()
    expect(within(cleared).getByText('All 14 checks passed')).toBeInTheDocument()
    expect(within(cleared).getByText('Payment requested: the customer pays 20% of the contract for Structural Work')).toBeInTheDocument()
    expect(within(cleared).getByText(/Masonry Work starts once Finance confirms it/)).toBeInTheDocument()
    // No amount anywhere on the stage, and nobody in Project Management records a payment.
    expect(cleared.textContent).not.toMatch(/₹/)
    expect(within(cleared).queryByRole('button', { name: /Record payment|Recommend/ })).not.toBeInTheDocument()
  })

  it('raises an NCR when an item fails, with the corrective action', async () => {
    renderAt('/projects/KX-2025-000437?tab=construction', 'qe-anjali')
    const stage = await screen.findByRole('region', { name: 'Construction stage: Structural Work' })
    for (const radio of within(stage).getAllByRole('radio', { name: 'Yes' })) fireEvent.click(radio)
    fireEvent.click(within(within(stage).getByRole('radiogroup', { name: 'Hold point 5: Beam and Slab Reinforcement' })).getByRole('radio', { name: 'No' }))
    fireEvent.change(within(stage).getByLabelText('Hold point 5: Beam and Slab Reinforcement: what is wrong'), { target: { value: 'Chairs missing under the top mesh' } })
    fireEvent.change(within(stage).getByLabelText(/Corrective action for the contractor/), { target: { value: 'Provide chairs at 1 m centres' } })
    fireEvent.change(within(stage).getByLabelText(/Rectify by/), { target: { value: '2026-11-20' } })
    fireEvent.click(within(stage).getByRole('button', { name: /Raise NCR/ }))
    await waitFor(() => expect(screen.getAllByText('Quality Rectification Pending').length).toBeGreaterThan(0))
    expect(screen.getByText(/NCR-001 · Non-Conformance Report/)).toBeInTheDocument()
  })

  it('attaches files to a progress report: added, removed, and kept on the report', async () => {
    renderAt('/projects/KX-2025-000437?tab=construction', 'pm-deepak')
    const input = await screen.findByLabelText('Report photos')
    fireEvent.change(input, { target: { files: [new File(['x'], 'slab-pour.jpg', { type: 'image/jpeg' }), new File(['y'], 'shuttering.jpg', { type: 'image/jpeg' })] } })
    const attached = await screen.findByRole('list', { name: 'Attached files' })
    expect(within(attached).getByText('slab-pour.jpg')).toBeInTheDocument()
    fireEvent.click(within(attached).getByRole('button', { name: 'Remove shuttering.jpg' }))
    expect(within(attached).queryByText('shuttering.jpg')).not.toBeInTheDocument()
    expect(within(attached).getByText('slab-pour.jpg')).toBeInTheDocument()
  })

  it('keeps the risk register inside stage 3A, so the stage says where to add the missing risk', async () => {
    renderWithProject('/projects/KX-2026-000124?tab=stages', 'pm-rajat', 'KX-2026-000124', project => { project.steps.s3a = undefined; project.steps.s3b = undefined; project.risks = [] })
    const stage = await screen.findByRole('region', { name: /^Stage 3:/ })
    const register = within(stage).getByText('Project Risk Register').closest('div')!
    expect(within(stage).getByText('At least one risk in the Project Risk Register')).toBeInTheDocument()
    expect(within(stage).getByRole('button', { name: /Add a risk/ })).toBeInTheDocument()
    // The schedule typed so far stays while a risk is added.
    fireEvent.change(document.getElementById('s3a-constructionStart')!, { target: { value: '2026-12-10' } })
    fireEvent.change(within(register).getByPlaceholderText(/Rain delays/), { target: { value: 'Late steel delivery' } })
    fireEvent.change(within(register).getByPlaceholderText(/site engineer/), { target: { value: 'Rajat Khurana' } })
    fireEvent.change(within(register).getByPlaceholderText(/dewatering/), { target: { value: 'Order the steel two weeks early' } })
    fireEvent.click(within(register).getByRole('button', { name: /Add risk/ }))
    expect(await within(stage).findByText('Late steel delivery')).toBeInTheDocument()
    expect(within(stage).queryByText('At least one risk in the Project Risk Register')).not.toBeInTheDocument()
    expect(document.getElementById('s3a-constructionStart')).toHaveValue('2026-12-10')
  })

  it('links a checkpoint’s missing item to the register on another tab', async () => {
    renderWithProject('/projects/KX-2026-000109?tab=stages', 'pm-rajat', 'KX-2026-000109', project => {
      project.safety.push({ id: 'SO-099', observation: 'No edge protection on the first-floor slab', severity: 'High', raisedOn: '2026-11-14', raisedBy: 'Anjali Rao' })
    })
    const checkpoint = await screen.findByRole('region', { name: /^Checkpoint 1:/ })
    expect(within(checkpoint).getByText('No open high-severity safety observation')).toBeInTheDocument()
    fireEvent.click(within(checkpoint).getByRole('button', { name: /Go to safety observations/ }))
    expect(await screen.findByRole('heading', { name: 'Site Safety Observation Register' })).toBeInTheDocument()
    expect(screen.getByText('No edge protection on the first-floor slab')).toBeInTheDocument()
  })

  it('shows the Head what to approve', async () => {
    renderAt('/approvals', 'pm-deepak')
    const row = async (name: string) => (await screen.findAllByText(name))[0].closest('tr')!
    expect(within(await row('Jaspreet Bhullar')).getByText('You')).toBeInTheDocument()
    expect(within(await row('Deepa Krishnan')).getByText('You')).toBeInTheDocument()
    expect(within(await row('Naveen Kapoor')).getByText('Stage 2: allocate the project manager')).toBeInTheDocument()
    expect(within(await row('Gaurav Khanna')).getByText('Customer, then Head')).toBeInTheDocument()
  })

  it('lists the Quality Engineer’s queue and the open NCR', async () => {
    renderAt('/quality', 'qe-anjali')
    expect(await screen.findByText('WIR-003 · Structural Work')).toBeInTheDocument()
    expect(screen.getByText('Stage 9 · Final Quality Inspection Checklist')).toBeInTheDocument()
    expect(screen.getByText('Stage 3B · Quality Inspection & Monitoring Plan')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'NCR-001' })).toBeInTheDocument()
  })

  it('shows the document’s sample snag list on stage 10', async () => {
    renderAt('/projects/KX-2025-000371', 'pm-rajat')
    const stage10 = await screen.findByRole('region', { name: 'Stage 10: Snag List Preparation & Defect Rectification' })
    for (const issue of ['Paint finishing issue', 'Water leakage', 'Door alignment issue', 'Hollow floor tile', 'Electrical socket not functioning', 'Window sealing issue']) expect(within(stage10).getByText(issue)).toBeInTheDocument()
    expect(within(stage10).getByText(/4 snags still open/)).toBeInTheDocument()
  })

  it('lists the 35 mandatory documents', async () => {
    renderAt('/projects/KX-2025-000314?tab=documents', 'pm-rajat')
    expect(await screen.findByText('Architecture to Project Management Handover Checklist')).toBeInTheDocument()
    expect(screen.getByText('Post-Construction Service Request Tracker')).toBeInTheDocument()
    expect(screen.getByText(/26 of 35 in place/)).toBeInTheDocument()
  })

  it('keeps the Team page for the Head and a closed project read-only', async () => {
    renderAt('/team', 'pm-rajat')
    expect(await screen.findByText('This area is restricted')).toBeInTheDocument()
    cleanup()
    renderAt('/projects/KX-2024-000388', 'pm-rajat')
    expect(await screen.findByText(/It is read-only/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add note/ })).not.toBeInTheDocument()
  })
})
