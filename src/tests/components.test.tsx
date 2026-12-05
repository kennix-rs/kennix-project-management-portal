import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../App'
import { AUTH_KEY, AuthProvider } from '../contexts/AuthContext'
import { DataProvider } from '../contexts/DataContext'
import { ToastProvider } from '../contexts/ToastContext'
import { previewUsers } from '../data/fixtures'

function renderAt(path: string, userId?: string) {
  localStorage.clear()
  if (userId) localStorage.setItem(AUTH_KEY, JSON.stringify(previewUsers.find(user => user.id === userId)))
  return render(<MemoryRouter initialEntries={[path]}><AuthProvider><ToastProvider><DataProvider><App/></DataProvider></ToastProvider></AuthProvider></MemoryRouter>)
}

beforeEach(() => localStorage.clear())

describe('Project Management portal', () => {
  it('shows the sign-in page with the preview accounts', () => {
    renderAt('/login')
    expect(screen.getByText('Sign in to your Kennix project management workspace.')).toBeInTheDocument()
    for (const user of previewUsers) expect(screen.getByText(user.name)).toBeInTheDocument()
  })

  it('shows a project manager’s tiles on the home page', async () => {
    renderAt('/home', 'pm-rajat')
    const tile = async (label: string) => (await screen.findByText(label)).closest('a')!
    // Rajat: 9 active (Usha Pillai is closed), Neelam Arya and Ritika Jain under construction,
    // and three items for Quality (Neelam's inspection, Priyanka Goel's ITP, Kiran Bhatt's final inspection).
    expect(within(await tile('Active projects')).getByText('9')).toBeInTheDocument()
    expect(within(await tile('Under construction')).getByText('2')).toBeInTheDocument()
    expect(within(await tile('Waiting for Quality')).getByText('3')).toBeInTheDocument()
    expect(within(await tile('Milestone payments pending')).getByText('1')).toBeInTheDocument()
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
    expect(within(stage).getByText('Hold point 4: Column Reinforcement')).toBeInTheDocument()
    expect(within(stage).getByText('Hold point 5: Beam and Slab Reinforcement')).toBeInTheDocument()
    expect(within(stage).getByText(/Still needed \(7\)/)).toBeInTheDocument()
    for (const radio of within(stage).getAllByRole('radio', { name: 'Yes' })) fireEvent.click(radio)
    fireEvent.click(within(stage).getByRole('button', { name: /Issue quality clearance/ }))
    await waitFor(() => expect(screen.getAllByText('Quality Inspection Cleared').length).toBeGreaterThan(0))
    const cleared = screen.getByRole('region', { name: 'Construction stage: Structural Work' })
    // The stage's badge and its inspection history both say so.
    expect(within(cleared).getAllByText('Cleared')).toHaveLength(2)
    expect(within(cleared).getByText('All 7 checks passed')).toBeInTheDocument()
    // Stage 7 is the project manager's: the Quality Engineer can't recommend the payment.
    expect(within(cleared).getByText('Cleared: the project manager recommends the milestone payment.')).toBeInTheDocument()
    expect(within(cleared).queryByRole('button', { name: /Recommend milestone payment/ })).not.toBeInTheDocument()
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
