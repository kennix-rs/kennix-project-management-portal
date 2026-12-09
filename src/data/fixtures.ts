/**
 * Quality & Project Management demo data. It continues the Architecture demo (kennix-architecture-portal
 * fixtures):
 * - **Sunita Rana (KX-2026-000139)** was handed over by Architecture on 10 Nov 2026 (joint meeting on
 *   8 Nov with Shreya Kulkarni, Shivalik Builders and Rajat Khurana): the same final quotation FQ-000139
 *   (₹1.29 Cr), tri-party agreement TPA-000139, MC Panchkula permit and 20% received. Rajat is verifying
 *   the handover documents (stage 1).
 * - **Devinder Grewal (KX-2026-000147)** is at Architecture stage 14 (checkpoint 4 signed off on 14 Nov):
 *   shown as arriving from Architecture.
 * - Seventeen earlier projects exist only in this demo to show every later stage: four 2026 journeys
 *   before construction, and 2025 and 2024 journeys in construction, completion, handover and warranty.
 * The demo clock starts Monday 16 Nov 2026, 10:00 IST.
 */
import { CONSTRUCTION_STAGES, FINAL_INSPECTION, HANDOVER_CHECKLIST, HANDOVER_KIT, KICKOFF_ATTENDEES, READINESS_CHECKLIST, stageChecklist, stageWorks, WALKTHROUGH_ACTIVITIES } from '../lib/checklists'
import { milestoneAmount, moneySummary, stepById, warrantyEnds } from '../lib/rules'
import { REFERENCE_NOW, teamReference, today } from '../lib/utils'
import type {
  ConstructionStageId, NonConformance, IncomingProject, PackageType, Project, ProjectManagementState, Snag, StepId, User,
} from '../types'

export const PASSWORD = 'Preview@123'

export const previewUsers: User[] = [
  { id: 'pm-rajat', name: 'Rajat Khurana', email: 'rajat.khurana@kennix.in', role: 'project_manager', title: 'Project Manager', initials: 'RK', managerId: 'pm-deepak' },
  { id: 'pm-sahil', name: 'Sahil Grover', email: 'sahil.grover@kennix.in', role: 'project_manager', title: 'Project Manager', initials: 'SG', managerId: 'pm-deepak' },
  { id: 'qe-anjali', name: 'Anjali Rao', email: 'anjali.rao@kennix.in', role: 'quality_engineer', title: 'Quality Engineer', initials: 'AR', managerId: 'pm-deepak' },
  { id: 'pm-deepak', name: 'Deepak Joshi', email: 'deepak.joshi@kennix.in', role: 'head', title: 'Head of Project Management', initials: 'DJ' },
]

const userName = (id: string) => previewUsers.find(user => user.id === id)?.name ?? id
const HEAD = 'Deepak Joshi'
const QE = 'Anjali Rao'
/** Finance's preview users (they sign in to the Finance portal, not here). */
const FINANCE = 'Aakash Verma'
const FINANCE_MANAGER = 'Rohini Iyer'
const ist = (date: string, time = '10:00') => new Date(`${date}T${time}:00+05:30`).toISOString()
const plusDays = (iso: string, days: number) => new Date(new Date(iso).getTime() + days * 86_400_000).toISOString()
const day = (iso: string) => today(new Date(iso))

let counter = 0
const id = (prefix: string) => `${prefix}-${String(++counter).padStart(4, '0')}`
const seq = (prefix: string, n: number) => `${prefix}-${String(n).padStart(3, '0')}`

// --- Rows ------------------------------------------------------------------------------------------

interface Row {
  journeyId: string
  name: string
  city: string
  state: string
  pincode: string
  locality: string
  pm: string
  architect: string
  salesOwner: string
  contractor: string
  packageType: PackageType
  propertyType: string
  plotSize: string
  builtUpArea: string
  floors: string
  finalQuotation: number
  token: number
  authority: string
  /** When Architecture handed the project over (its stage 14). */
  receivedAt: string
  /** The last event applied, and when it happened. */
  upTo?: EventKey
  lastAt?: string
  /** A construction stage whose first inspection failed (an NCR, rectified and reinspected). */
  ncrAt?: ConstructionStageId
  partial?: (project: Project, times: Map<EventKey, string>) => void
}

const shivalik = 'Shivalik Builders'
const aravali = 'Aravali Infra Builders'

const rows: Row[] = [
  // From the Architecture demo: handed over on 10 Nov 2026 (Architecture stage 14), meeting 8 Nov.
  { journeyId: 'KX-2026-000139', name: 'Sunita Rana', city: 'Panchkula', state: 'Haryana', pincode: '134113', locality: 'Sector 15', pm: 'pm-rajat', architect: 'Shreya Kulkarni', salesOwner: 'Manish Kohli', contractor: shivalik, packageType: 'Basic', propertyType: 'Independent House', plotSize: '1,500 Sqft', builtUpArea: '1,500 sq ft', floors: 'G+1', finalQuotation: 1_29_00_000, token: 2_00_000, authority: 'MC Panchkula', receivedAt: '2026-11-10T06:30:00.000Z',
    partial: project => {
      const data: Record<string, string> = { verifiedOn: '', checklistFile: '', remarks: 'MEP and GFC sets to check against the coordinated set.' }
      for (const item of HANDOVER_CHECKLIST.slice(0, 8)) data[item.key] = 'Yes'
      project.steps.s1 = { data, savedAt: ist('2026-11-13', '18:10') }
    } },
  // Earlier 2026 journeys (this demo only), before construction.
  { journeyId: 'KX-2026-000131', name: 'Naveen Kapoor', city: 'Mohali', state: 'Punjab', pincode: '160071', locality: 'Sector 79', pm: 'pm-sahil', architect: 'Nikhil Bose', salesOwner: 'Ishaan Bhatia', contractor: shivalik, packageType: 'Standard', propertyType: 'Independent House', plotSize: '2,250 Sqft', builtUpArea: '2,400 sq ft', floors: 'G+1', finalQuotation: 2_05_00_000, token: 2_00_000, authority: 'GMADA', receivedAt: ist('2026-11-04', '16:00'), upTo: 's1', lastAt: ist('2026-11-12', '17:30') },
  { journeyId: 'KX-2026-000124', name: 'Priyanka Goel', city: 'Zirakpur', state: 'Punjab', pincode: '140603', locality: 'VIP Road', pm: 'pm-rajat', architect: 'Shreya Kulkarni', salesOwner: 'Tanvi Arora', contractor: shivalik, packageType: 'Standard', propertyType: 'Independent House', plotSize: '1,800 Sqft', builtUpArea: '2,100 sq ft', floors: 'G+1', finalQuotation: 1_78_00_000, token: 2_00_000, authority: 'MC Zirakpur', receivedAt: ist('2026-10-12', '12:00'), upTo: 's3a', lastAt: ist('2026-11-11', '17:00') },
  { journeyId: 'KX-2026-000117', name: 'Mohit Sood', city: 'Chandigarh', state: 'Chandigarh', pincode: '160047', locality: 'Sector 47', pm: 'pm-sahil', architect: 'Nikhil Bose', salesOwner: 'Manish Kohli', contractor: shivalik, packageType: 'Luxury', propertyType: 'Duplex Villa', plotSize: '3,000 Sqft', builtUpArea: '3,200 sq ft', floors: 'G+2', finalQuotation: 3_25_00_000, token: 3_00_000, authority: 'Chandigarh Estate Office', receivedAt: ist('2026-09-28', '12:00'), upTo: 's3b', lastAt: ist('2026-11-06', '16:00'),
    partial: (project, times) => {
      const data = stepData(project, 's4', times.get('s3b')!)
      for (const key of ['R6', 'R7', 'R11', 'R12', 'R13', 'R14', 'inspectedOn', 'report']) delete data[key]
      data.R6 = 'No'
      project.steps.s4 = { data, savedAt: ist('2026-11-14', '17:45') }
    } },
  { journeyId: 'KX-2026-000109', name: 'Jaspreet Bhullar', city: 'Ludhiana', state: 'Punjab', pincode: '141012', locality: 'Sarabha Nagar', pm: 'pm-rajat', architect: 'Farhan Siddiqui', salesOwner: 'Tanvi Arora', contractor: shivalik, packageType: 'Standard', propertyType: 'Independent House', plotSize: '2,000 Sqft', builtUpArea: '2,300 sq ft', floors: 'G+1', finalQuotation: 1_96_00_000, token: 2_00_000, authority: 'MC Ludhiana', receivedAt: ist('2026-09-14', '12:00'), upTo: 's4', lastAt: ist('2026-11-12', '17:00'),
    partial: project => askSignOff(project, 'cp1', ist('2026-11-13', '11:00'), 'Site ready; labour, materials and safety in place.') },
  // 2025 journeys (this demo only), in construction.
  { journeyId: 'KX-2025-000452', name: 'Aman Chopra', city: 'Mohali', state: 'Punjab', pincode: '140308', locality: 'Sector 82', pm: 'pm-sahil', architect: 'Nikhil Bose', salesOwner: 'Ishaan Bhatia', contractor: shivalik, packageType: 'Standard', propertyType: 'Independent House', plotSize: '2,250 Sqft', builtUpArea: '2,600 sq ft', floors: 'G+1', finalQuotation: 2_24_00_000, token: 2_00_000, authority: 'GMADA', receivedAt: ist('2026-08-24', '12:00'), upTo: 'foundation:start', lastAt: ist('2026-10-12', '09:00') },
  { journeyId: 'KX-2025-000437', name: 'Neelam Arya', city: 'Panchkula', state: 'Haryana', pincode: '134112', locality: 'Sector 20', pm: 'pm-rajat', architect: 'Shreya Kulkarni', salesOwner: 'Manish Kohli', contractor: shivalik, packageType: 'Standard', propertyType: 'Independent House', plotSize: '2,000 Sqft', builtUpArea: '2,350 sq ft', floors: 'G+1', finalQuotation: 2_02_00_000, token: 2_00_000, authority: 'MC Panchkula', receivedAt: ist('2026-05-04', '12:00'), upTo: 'structure:wir', lastAt: ist('2026-11-14', '11:00') },
  { journeyId: 'KX-2025-000421', name: 'Vivek Thakur', city: 'Gurugram', state: 'Haryana', pincode: '122011', locality: 'Sector 56', pm: 'pm-sahil', architect: 'Nikhil Bose', salesOwner: 'Manish Kohli', contractor: aravali, packageType: 'Luxury', propertyType: 'Duplex Villa', plotSize: '2,700 Sqft', builtUpArea: '3,100 sq ft', floors: 'G+2', finalQuotation: 3_18_00_000, token: 3_00_000, authority: 'DTCP Haryana', receivedAt: ist('2026-02-09', '12:00'), upTo: 'mep:wir', lastAt: ist('2026-11-12', '15:00'),
    partial: project => failInspection(project, 'mep', ist('2026-11-13', '12:30'), { HP9: 'Pressure dropped from 10 to 8.5 kg/cm² in 30 minutes on the first-floor bathroom line.' }, 'Find and fix the leak on the first-floor bathroom line, then repeat the pressure test for 2 hours with the Quality Engineer present.', '2026-11-20') },
  { journeyId: 'KX-2025-000409', name: 'Ritika Jain', city: 'Mohali', state: 'Punjab', pincode: '160062', locality: 'Sector 69', pm: 'pm-rajat', architect: 'Farhan Siddiqui', salesOwner: 'Ishaan Bhatia', contractor: shivalik, packageType: 'Standard', propertyType: 'Independent House', plotSize: '2,250 Sqft', builtUpArea: '2,500 sq ft', floors: 'G+1', finalQuotation: 2_16_00_000, token: 2_00_000, authority: 'GMADA', receivedAt: ist('2026-01-12', '12:00'), upTo: 'waterproofing:rec', lastAt: ist('2026-11-11', '16:00') },
  { journeyId: 'KX-2025-000398', name: 'Gaurav Khanna', city: 'Chandigarh', state: 'Chandigarh', pincode: '160009', locality: 'Sector 9', pm: 'pm-sahil', architect: 'Shreya Kulkarni', salesOwner: 'Tanvi Arora', contractor: shivalik, packageType: 'Luxury', propertyType: 'Independent House', plotSize: '3,000 Sqft', builtUpArea: '3,000 sq ft', floors: 'G+1', finalQuotation: 2_88_00_000, token: 3_00_000, authority: 'Chandigarh Estate Office', receivedAt: ist('2025-10-13', '12:00'), upTo: 'finishing:start', lastAt: ist('2026-11-02', '09:00'), ncrAt: 'plastering',
    partial: project => {
      project.changes.push({ id: 'DCR-001', type: 'Design change request', raisedOn: '2026-11-09', raisedBy: 'Sahil Grover', requestedBy: 'Customer', description: 'Replace the living room false ceiling with a cove-lit gypsum ceiling and add two pendant points.', reason: 'Customer’s choice after the interior designer’s visit', costImpact: 1_85_000, timeImpactDays: 6 })
      project.escalations.push({ id: 'ESC-001', raisedOn: '2026-11-12', raisedBy: 'Gaurav Khanna (customer)', issue: 'Painter’s team absent for three days; worried about the 15 Dec move-in.', priority: 'High', recordedBy: 'Sahil Grover' })
      project.activities.unshift(
        { id: id('ACT'), type: 'Design change requested', description: 'DCR-001: Replace the living room false ceiling with a cove-lit gypsum ceiling and add two pendant points (₹1.85 L, 6 days).', actor: 'Sahil Grover', createdAt: ist('2026-11-09', '17:00') },
        { id: id('ACT'), type: 'Escalation', description: 'ESC-001 (High) from Gaurav Khanna (customer): Painter’s team absent for three days; worried about the 15 Dec move-in.', actor: 'Sahil Grover', createdAt: ist('2026-11-12', '13:00') },
      )
    } },
  { journeyId: 'KX-2025-000386', name: 'Kiran Bhatt', city: 'Zirakpur', state: 'Punjab', pincode: '140603', locality: 'Dhakoli', pm: 'pm-rajat', architect: 'Nikhil Bose', salesOwner: 'Ishaan Bhatia', contractor: shivalik, packageType: 'Basic', propertyType: 'Independent House', plotSize: '1,500 Sqft', builtUpArea: '1,750 sq ft', floors: 'G+1', finalQuotation: 1_32_00_000, token: 2_00_000, authority: 'MC Zirakpur', receivedAt: ist('2025-09-01', '12:00'), upTo: 'finishing:paid', lastAt: ist('2026-11-13', '16:00') },
  { journeyId: 'KX-2025-000371', name: 'Sanjay Kalra', city: 'Mohali', state: 'Punjab', pincode: '160059', locality: 'Sector 66', pm: 'pm-rajat', architect: 'Shreya Kulkarni', salesOwner: 'Manish Kohli', contractor: shivalik, packageType: 'Standard', propertyType: 'Independent House', plotSize: '2,250 Sqft', builtUpArea: '2,450 sq ft', floors: 'G+1', finalQuotation: 2_12_00_000, token: 2_00_000, authority: 'GMADA', receivedAt: ist('2025-08-04', '12:00'), upTo: 's9', lastAt: ist('2026-11-03', '17:00'),
    partial: project => sampleSnags(project) },
  { journeyId: 'KX-2025-000355', name: 'Lata Nair', city: 'Gurugram', state: 'Haryana', pincode: '122002', locality: 'DLF Phase 2', pm: 'pm-sahil', architect: 'Farhan Siddiqui', salesOwner: 'Manish Kohli', contractor: aravali, packageType: 'Luxury', propertyType: 'Independent House', plotSize: '2,700 Sqft', builtUpArea: '3,000 sq ft', floors: 'G+2', finalQuotation: 3_05_00_000, token: 3_00_000, authority: 'DTCP Haryana', receivedAt: ist('2025-07-01', '12:00'), upTo: 'cp3', lastAt: ist('2026-11-12', '12:00'),
    partial: project => { project.steps.s11 = { data: { W1: 'Yes', W2: 'Yes' }, savedAt: ist('2026-11-14', '16:20') } } },
  { journeyId: 'KX-2025-000342', name: 'Harjit Walia', city: 'New Chandigarh', state: 'Punjab', pincode: '140901', locality: 'Eco City', pm: 'pm-rajat', architect: 'Nikhil Bose', salesOwner: 'Tanvi Arora', contractor: shivalik, packageType: 'Standard', propertyType: 'Independent House', plotSize: '2,250 Sqft', builtUpArea: '2,500 sq ft', floors: 'G+1', finalQuotation: 2_20_00_000, token: 2_00_000, authority: 'GMADA', receivedAt: ist('2025-06-02', '12:00'), upTo: 's11', lastAt: ist('2026-11-09', '17:00'),
    partial: project => {
      project.changes.push({ id: 'VO-001', type: 'Additional work / variation order', raisedOn: '2026-07-14', raisedBy: 'Rajat Khurana', requestedBy: 'Customer', description: 'Solar water heater (300 L) and a rooftop pergola.', reason: 'Added by the customer during finishing', costImpact: 3_50_000, timeImpactDays: 5, customerApproval: { at: '2026-07-15', mode: 'WhatsApp', recordedBy: 'Rajat Khurana' }, decision: { status: 'Approved', at: ist('2026-07-16', '11:00'), by: HEAD, note: 'Within the package rates.' } })
      project.steps.s12a = { data: { notes: 'Final settlement demand sent: 5% and VO-001.' }, savedAt: ist('2026-11-12', '15:00') }
      project.steps.s12b = { data: Object.fromEntries(HANDOVER_KIT.slice(0, 16).map(item => [item.key, item.allowNA && item.key !== 'KIT7' ? 'N/A' : 'Yes'])), savedAt: ist('2026-11-13', '16:30') }
    } },
  { journeyId: 'KX-2025-000328', name: 'Deepa Krishnan', city: 'Noida', state: 'Uttar Pradesh', pincode: '201304', locality: 'Sector 137', pm: 'pm-sahil', architect: 'Shreya Kulkarni', salesOwner: 'Manish Kohli', contractor: aravali, packageType: 'Standard', propertyType: 'Independent House', plotSize: '2,000 Sqft', builtUpArea: '2,300 sq ft', floors: 'G+1', finalQuotation: 1_98_00_000, token: 2_00_000, authority: 'Noida Authority', receivedAt: ist('2025-05-05', '12:00'), upTo: 's12a', lastAt: ist('2026-11-13', '15:00'),
    partial: project => askSignOff(project, 'cp4', ist('2026-11-14', '12:00'), 'Customer accepted on 6 Nov; settled in full; handover kit ready.') },
  { journeyId: 'KX-2025-000314', name: 'Rohan Kapur', city: 'Panchkula', state: 'Haryana', pincode: '134109', locality: 'Sector 4', pm: 'pm-rajat', architect: 'Farhan Siddiqui', salesOwner: 'Tanvi Arora', contractor: shivalik, packageType: 'Standard', propertyType: 'Independent House', plotSize: '2,000 Sqft', builtUpArea: '2,250 sq ft', floors: 'G+1', finalQuotation: 1_92_00_000, token: 2_00_000, authority: 'MC Panchkula', receivedAt: ist('2025-04-01', '12:00'), upTo: 'cp4', lastAt: ist('2026-11-14', '12:00') },
  // 2024 journeys (this demo only): warranty and closed.
  { journeyId: 'KX-2024-000527', name: 'Anil Saxena', city: 'Mohali', state: 'Punjab', pincode: '160055', locality: 'Sector 70', pm: 'pm-sahil', architect: 'Nikhil Bose', salesOwner: 'Ishaan Bhatia', contractor: shivalik, packageType: 'Standard', propertyType: 'Independent House', plotSize: '2,250 Sqft', builtUpArea: '2,400 sq ft', floors: 'G+1', finalQuotation: 2_08_00_000, token: 2_00_000, authority: 'GMADA', receivedAt: ist('2024-12-02', '12:00'), upTo: 'warranty', lastAt: ist('2026-01-21', '11:00'),
    partial: project => {
      project.serviceRequests.push(
        { id: 'SR-002', reportedOn: '2026-11-10', issue: 'Damp patch on the guest bedroom wall below the terrace outlet.', location: 'Guest bedroom', category: 'Waterproofing', priority: 'High', underLiability: true, recordedBy: 'Sahil Grover', status: 'In progress' },
        { id: 'SR-001', reportedOn: '2026-03-18', issue: 'Kitchen sink drain slow; water backs up.', location: 'Kitchen', category: 'Plumbing', priority: 'Medium', underLiability: true, recordedBy: 'Sahil Grover', status: 'Closed', resolution: { at: ist('2026-03-20', '15:00'), by: 'Sahil Grover', notes: 'Contractor’s plumber cleared the trap and re-sloped the outlet.' } },
      )
    } },
  { journeyId: 'KX-2024-000388', name: 'Usha Pillai', city: 'Chandigarh', state: 'Chandigarh', pincode: '160036', locality: 'Sector 36', pm: 'pm-rajat', architect: 'Shreya Kulkarni', salesOwner: 'Manish Kohli', contractor: shivalik, packageType: 'Standard', propertyType: 'Independent House', plotSize: '2,000 Sqft', builtUpArea: '2,200 sq ft', floors: 'G+1', finalQuotation: 1_86_00_000, token: 2_00_000, authority: 'Chandigarh Estate Office', receivedAt: ist('2024-09-02', '12:00'), upTo: 'warranty', lastAt: ist('2025-10-29', '11:00'),
    partial: project => {
      project.serviceRequests.push({ id: 'SR-001', reportedOn: '2026-02-04', issue: 'Bathroom door lock jammed.', location: 'Master bathroom', category: 'Finishing', priority: 'Low', underLiability: true, recordedBy: 'Rajat Khurana', status: 'Closed', resolution: { at: ist('2026-02-05', '13:00'), by: 'Rajat Khurana', notes: 'Lock replaced by the contractor.' } })
      project.closed = { at: ist('2026-11-05', '12:00'), by: 'Rajat Khurana', notes: 'Defect liability period over with no open service requests; customer satisfied.' }
      project.activities.unshift({ id: id('ACT'), type: 'Project closed', description: project.closed.notes, actor: 'Rajat Khurana', createdAt: project.closed.at })
    } },
]

// --- Timeline --------------------------------------------------------------------------------------

type StageEvent = 'start' | 'wir' | 'clear' | 'rec' | 'paid'
type EventKey = 's1' | 'alloc' | 's2' | 's3a' | 's3b' | 's4' | 'cp1' | 'start' | `${ConstructionStageId}:${StageEvent}` | 's9' | 's10' | 'cp3' | 's11' | 's12b' | 's12a' | 'cp4' | 's13' | 'warranty'

/** Nominal days after the handover, before scaling to each project's own dates. */
function nominalOffsets() {
  const offsets = new Map<EventKey, number>([['s1', 3], ['alloc', 4], ['s2', 9], ['s3a', 16], ['s3b', 18], ['s4', 28], ['cp1', 31], ['start', 35]])
  let cursor = 35
  for (const stage of CONSTRUCTION_STAGES) {
    const start = cursor + (stage.id === 'foundation' ? 3 : 2)
    offsets.set(`${stage.id}:start`, start)
    offsets.set(`${stage.id}:wir`, start + stage.days)
    offsets.set(`${stage.id}:clear`, start + stage.days + 2)
    offsets.set(`${stage.id}:rec`, start + stage.days + 3)
    offsets.set(`${stage.id}:paid`, start + stage.days + 11)
    cursor = start + stage.days + 3
  }
  const paidLast = offsets.get('finishing:paid')!
  offsets.set('s9', paidLast + 4)
  offsets.set('s10', paidLast + 22)
  offsets.set('cp3', paidLast + 24)
  offsets.set('s11', paidLast + 30)
  offsets.set('s12b', paidLast + 38)
  offsets.set('s12a', paidLast + 40)
  offsets.set('cp4', paidLast + 42)
  offsets.set('s13', paidLast + 47)
  offsets.set('warranty', paidLast + 48)
  return offsets
}

const OFFSETS = nominalOffsets()
const ORDER = [...OFFSETS.entries()].sort((a, b) => a[1] - b[1]).map(([key]) => key)

/** The project's events up to `upTo`, each at a real time (nominal days scaled to the project's dates). */
function timeline(row: Row) {
  const times = new Map<EventKey, string>()
  if (!row.upTo) return { times, planned: () => '' }
  const limit = OFFSETS.get(row.upTo)!
  const start = new Date(row.receivedAt).getTime()
  /** Real milliseconds per nominal day. */
  const scale = (new Date(row.lastAt!).getTime() - start) / limit
  for (const key of ORDER) {
    const offset = OFFSETS.get(key)!
    if (offset > limit) continue
    times.set(key, new Date(start + offset * scale).toISOString())
  }
  /** The baseline schedule planned a little faster (97%) than the project actually went. */
  const planned = (key: EventKey) => day(new Date(start + OFFSETS.get(key)! * scale * 0.97).toISOString())
  return { times, planned }
}

// --- Sample answers --------------------------------------------------------------------------------

const yes = (items: { key: string }[]) => Object.fromEntries(items.map(item => [item.key, 'Yes']))

/** Planned dates for the Baseline Construction Schedule. */
function baseline(planned: (key: EventKey) => string) {
  const data: Record<string, string> = { constructionStart: planned('start') }
  for (const stage of CONSTRUCTION_STAGES) {
    data[`${stage.id}Start`] = planned(`${stage.id}:start`)
    data[`${stage.id}Finish`] = planned(`${stage.id}:clear`)
  }
  return data
}

function stepData(project: Project, step: StepId, at: string, times?: Map<EventKey, string>, planned?: (key: EventKey) => string): Record<string, string> {
  const suffix = project.journeyId.slice(-6)
  const engineer = project.handover.contractor === aravali ? 'Er. Vipin Yadav' : 'Er. Harish Rawat'
  switch (step) {
    case 's1': return { ...yes(HANDOVER_CHECKLIST), verifiedOn: day(at), checklistFile: `Handover-checklist-${suffix}.pdf`, remarks: '' }
    case 's2': return { ...yes(KICKOFF_ATTENDEES), meetingAt: plusDays(at, -0.1), minutes: `Kickoff-minutes-${suffix}.pdf`, decisions: 'Scope and GFC set confirmed; site access from the east gate; weekly report every Saturday; foundation to start after checkpoint 1.', customerUpdates: 'Weekly report on WhatsApp' }
    case 's3a': return { plan: `Project-Management-Plan-${suffix}.pdf`, scheduleFile: `Baseline-schedule-${suffix}.pdf`, ...baseline(planned!) }
    case 's3b': return { itp: `ITP-${suffix}.pdf`, qualityEngineer: QE, consultant: 'Er. Mohan Lal, StruCheck Consultants', lab: 'Punjab Testing Labs, Mohali', holdPoints: 'All 11 hold points are in the ITP', notes: '' }
    case 's4': return { ...yes(READINESS_CHECKLIST), R10: 'N/A', inspectedOn: day(at), report: `Site-inspection-report-${suffix}.pdf`, siteEngineer: `${engineer} (${project.handover.contractor})`, labour: '16 workers, concrete mixer, vibrator and bar-bending machine', notes: '' }
    case 's9': return { ...yes(FINAL_INSPECTION), inspectedOn: day(at), consultant: 'Er. Mohan Lal, StruCheck Consultants', structuralReport: `Final-structural-inspection-${suffix}.pdf`, hp11: 'Passed' }
    case 's10': return { closureReport: `Snag-list-closure-report-${suffix}.pdf`, notes: '' }
    case 's11': return {
      ...yes(WALKTHROUGH_ACTIVITIES), W9: 'N/A', walkthroughAt: plusDays(at, -1), observations: 'Customer happy with the finish; asked for the maintenance guide in Hindi too.',
      acceptedOn: day(at), acceptanceForm: `Customer-final-acceptance-${suffix}.pdf`, handoverDate: times?.get('s13') ? day(times.get('s13')!) : [day(plusDays(at, 15)), today(REFERENCE_NOW)].sort()[0],
    }
    case 's12a': return { statement: `Final-reconciliation-statement-${suffix}.pdf`, notes: '' }
    case 's12b': return { ...Object.fromEntries(HANDOVER_KIT.map(item => [item.key, item.allowNA && item.key === 'KIT6' ? 'N/A' : 'Yes'])), handoverChecklist: `Project-handover-checklist-${suffix}.pdf` }
    case 's13': return {
      handedOverOn: day(at), keySets: '3 sets (main door, gate, terrace)', kitHandedOver: 'Yes, all items', warranties: 'Yes', customerSigned: day(at), contractorSigned: day(at), kennixSigned: day(at),
      certificate: `Handover-certificate-${suffix}-signed.pdf`, rating: '5 · Excellent', feedbackForm: `Customer-feedback-${suffix}.pdf`, feedback: 'Smooth handover; the weekly reports kept us informed.',
    }
    default: return {}
  }
}

const MATERIALS: Record<ConstructionStageId, [string, string, string]> = {
  foundation: ['Cement (OPC 53)', 'UltraTech OPC 53, IS 269', '400 bags'],
  plinth: ['TMT steel bars', 'Tata Tiscon Fe 550D, 8–16 mm', '6.5 t'],
  structure: ['Ready-mix concrete', 'M25, 20 mm aggregate', '62 m³'],
  masonry: ['Fly-ash bricks', '230 × 110 × 75 mm, class 7.5', '28,000 nos'],
  mep: ['CPVC pipes and fittings', 'Astral CPVC Pro, SDR 11', '1 lot'],
  waterproofing: ['Waterproofing membrane', 'Dr. Fixit Pidifin 2K', '45 sets'],
  plastering: ['Plastering sand', 'Washed, zone II', '30 m³'],
  flooring: ['Vitrified tiles', 'Kajaria 800 × 800, GVT', '2,600 sq ft'],
  finishing: ['Interior emulsion', 'Asian Paints Royale', '180 L'],
}

const TESTS: Partial<Record<ConstructionStageId, string>> = {
  foundation: '7-day and 28-day concrete cube test',
  structure: '28-day concrete cube test (slab)',
  plinth: 'Steel tensile and bend test',
  mep: 'Plumbing pressure test (10 kg/cm², 2 hours)',
  waterproofing: 'Ponding test (48 hours)',
  finishing: 'Electrical insulation and earth resistance test',
}

function event(project: Project, type: string, description: string, actor: string, createdAt: string) {
  project.activities.unshift({ id: id('ACT'), type, description, actor, createdAt })
}

function askSignOff(project: Project, checkpoint: 'cp1' | 'cp3' | 'cp4', at: string, note: string) {
  const pm = userName(project.projectManagerId)
  project.checkpoints[checkpoint] = { returns: [], requested: { at, by: pm, note } }
  event(project, 'Sign-off requested', `${checkpoint === 'cp1' ? 'Checkpoint 1' : checkpoint === 'cp3' ? 'Checkpoint 3' : 'Checkpoint 4'}: ${note}`, pm, at)
}

/** The Quality Engineer's inspection fails: a Non-Conformance Report for the contractor. */
function failInspection(project: Project, stage: ConstructionStageId, at: string, failures: Record<string, string>, correctiveAction: string, dueOn: string) {
  const record = project.construction.stages[stage]!
  const inspection = record.inspections.at(-1)!
  const answers = Object.fromEntries(stageChecklist(stage).map(item => [item.key, failures[item.key] ? { answer: 'No' as const, comment: failures[item.key] } : { answer: 'Yes' as const, comment: '' }]))
  inspection.result = { at, by: QE, answers, consultant: '', testReports: stage === 'mep' ? 'Pressure-test-record.pdf' : '', outcome: 'Non-conformance' }
  const items = stageChecklist(stage).filter(item => failures[item.key]).map(item => item.label)
  const ncr: NonConformance = { id: seq('NCR', project.ncrs.length + 1), stage, inspectionId: inspection.id, raisedAt: at, raisedBy: QE, items, correctiveAction, dueOn }
  project.ncrs.push(ncr)
  event(project, 'Non-conformance', `${ncr.id} on ${CONSTRUCTION_STAGES.find(item => item.id === stage)!.title} (${inspection.id}): ${items.join('; ')}. Rectify by ${dueOn}.`, QE, at)
  return ncr
}

/** The sample snag list from the document (SN-001 to SN-006), from the final inspection's "No" items. */
function sampleSnags(project: Project) {
  const s9 = project.steps.s9!
  const notes: Record<string, string> = {
    F8: 'Seepage under the master bathroom vanity.', F14: 'Study room socket dead.', F19: 'Hollow-sounding tile near the kitchen sink.',
    F20: 'Patchy finish on the living room wall.', F21: 'Bedroom door rubs the frame; balcony window sealant gaps.',
  }
  for (const [key, note] of Object.entries(notes)) { s9.data[key] = 'No'; s9.data[`${key}_note`] = note }
  const raisedAt = plusDays(s9.completedAt!, 1)
  const base = { owner: 'Er. Harish Rawat (Shivalik Builders)', source: 'Final inspection' as const, raisedBy: QE, raisedAt, reopened: [] }
  const rectified = (afterPhoto: string, at: string) => ({ at, by: 'Rajat Khurana', afterPhoto, notes: 'Rectified by the contractor.' })
  const snags: Snag[] = [
    { ...base, id: 'SN-001', issue: 'Paint finishing issue', location: 'Living room', priority: 'Low', targetDate: '2026-11-20', beforePhoto: 'SN-001-before.jpg', checklistItem: 'F20', status: 'Open' },
    { ...base, id: 'SN-002', issue: 'Water leakage', location: 'Master bathroom', priority: 'High', targetDate: '2026-11-17', beforePhoto: 'SN-002-before.jpg', checklistItem: 'F8', status: 'In progress' },
    { ...base, id: 'SN-003', issue: 'Door alignment issue', location: 'Bedroom', priority: 'Medium', targetDate: '2026-11-19', beforePhoto: 'SN-003-before.jpg', checklistItem: 'F21', status: 'Open' },
    { ...base, id: 'SN-004', issue: 'Hollow floor tile', location: 'Kitchen', priority: 'Medium', targetDate: '2026-11-10', beforePhoto: 'SN-004-before.jpg', checklistItem: 'F19', status: 'Closed', rectified: rectified('SN-004-after.jpg', ist('2026-11-08', '16:00')), reinspection: { at: ist('2026-11-09', '11:00'), by: QE, evidence: 'SN-004-reinspection.jpg', note: 'Tile relaid; tap test sound.' } },
    { ...base, id: 'SN-005', issue: 'Electrical socket not functioning', location: 'Study room', priority: 'High', targetDate: '2026-11-17', beforePhoto: 'SN-005-before.jpg', checklistItem: 'F14', status: 'Open' },
    { ...base, id: 'SN-006', issue: 'Window sealing issue', location: 'Balcony', priority: 'Medium', targetDate: '2026-11-12', beforePhoto: 'SN-006-before.jpg', checklistItem: 'F21', status: 'Closed', rectified: rectified('SN-006-after.jpg', ist('2026-11-10', '15:00')), reinspection: { at: ist('2026-11-11', '12:00'), by: QE, evidence: 'SN-006-reinspection.jpg', note: 'Resealed; hose test dry.' } },
  ]
  project.snags = snags
  event(project, 'Defects recorded', '5 items of the final quality inspection need rectification; they go on the snag list (stage 10).', QE, s9.completedAt!)
  for (const snag of snags) event(project, 'Snag added', `${snag.id} (${snag.priority}): ${snag.issue}, ${snag.location}.`, QE, raisedAt)
  event(project, 'Snag closed', 'SN-004: reinspected and closed.', QE, ist('2026-11-09', '11:00'))
  event(project, 'Snag closed', 'SN-006: reinspected and closed.', QE, ist('2026-11-11', '12:00'))
}

/** Three snags found at the final inspection, all closed, for projects past stage 10. */
function closedSnags(project: Project, s9At: string, s10At: string) {
  const s9 = project.steps.s9!
  s9.data.F20 = 'No'; s9.data.F20_note = 'Touch-ups needed on the staircase wall.'
  s9.data.F21 = 'No'; s9.data.F21_note = 'Two windows stiff to close.'
  const raisedAt = plusDays(s9At, 1)
  const done = plusDays(s10At, -2)
  const base = { owner: `${project.handover.contractor === aravali ? 'Er. Vipin Yadav' : 'Er. Harish Rawat'} (${project.handover.contractor})`, source: 'Final inspection' as const, raisedBy: QE, raisedAt, reopened: [], status: 'Closed' as const, priority: 'Low' as const }
  const close = (snagId: string) => ({ rectified: { at: plusDays(done, -1), by: userName(project.projectManagerId), afterPhoto: `${snagId}-after.jpg`, notes: 'Rectified by the contractor.' }, reinspection: { at: done, by: QE, evidence: `${snagId}-reinspection.jpg`, note: 'Checked and accepted.' } })
  project.snags = [
    { ...base, id: 'SN-001', issue: 'Paint touch-ups on the staircase wall', location: 'Staircase', targetDate: day(plusDays(raisedAt, 10)), beforePhoto: 'SN-001-before.jpg', checklistItem: 'F20', ...close('SN-001') },
    { ...base, id: 'SN-002', issue: 'Window shutters stiff', location: 'Bedroom 2', targetDate: day(plusDays(raisedAt, 10)), beforePhoto: 'SN-002-before.jpg', checklistItem: 'F21', ...close('SN-002') },
    { ...base, id: 'SN-003', issue: 'Balcony window handle loose', location: 'Balcony', targetDate: day(plusDays(raisedAt, 10)), beforePhoto: 'SN-003-before.jpg', checklistItem: 'F21', ...close('SN-003') },
  ]
}

// --- Building a project ------------------------------------------------------------------------------

function buildProject(row: Row): Project {
  const suffix = row.journeyId.slice(-6)
  const due = Math.round(row.finalQuotation * 0.2)
  const project: Project = {
    journeyId: row.journeyId, reference: teamReference('PR', row.journeyId), receivedAt: row.receivedAt,
    customer: { name: row.name, mobile: `+91 98765${row.journeyId.slice(-5)}`, email: `${row.name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`, location: row.locality, city: row.city, state: row.state, pincode: row.pincode },
    handover: {
      architect: row.architect, meetingAt: plusDays(row.receivedAt, -2), handedOverAt: row.receivedAt, projectManager: userName(row.pm), contractor: row.contractor, salesOwner: row.salesOwner,
      packageType: row.packageType, propertyType: row.propertyType, plotSize: row.plotSize, builtUpArea: row.builtUpArea, floors: row.floors,
      finalQuotation: { number: `FQ-${suffix}`, amount: row.finalQuotation, fileName: `FQ-${suffix}.pdf` },
      agreement: { number: `TPA-${suffix}`, fileName: `TPA-${suffix}-signed.pdf`, signedOn: day(plusDays(row.receivedAt, -32)) },
      approvals: { authority: row.authority, permit: `BP/${suffix}/${row.journeyId.slice(3, 7)}`, approvedOn: day(plusDays(row.receivedAt, -17)), gfcFileName: 'GFC-drawings.pdf' },
      boqFileName: `BOQ-${suffix}.xlsx`, drawings: 'Design-A-rev2.pdf, Structural-drawings.pdf, Electrical-layout.pdf, Plumbing-layout.pdf, Coordinated-set-R1.pdf',
      initialPayment: { due, received: due, token: row.token }, notes: 'Site handed over with GFC set and BOQ.',
    },
    projectManagerId: row.pm, steps: {}, checkpoints: {}, construction: { stages: {} }, ncrs: [], reports: [], materials: [], tests: [], safety: [], communications: [],
    changes: [], escalations: [], risks: [], snags: [], settlements: [], serviceRequests: [], comments: [],
    activities: [{ id: id('ACT'), type: 'Received from Architecture', description: `Joint handover meeting with ${row.architect} (architect), ${row.contractor} (contractor) and ${userName(row.pm)} (project manager); Architecture stage 14 done.`, actor: row.architect, createdAt: row.receivedAt }],
  }
  if (row.journeyId === 'KX-2026-000139') {
    // Exactly as the Architecture demo recorded it.
    project.handover.meetingAt = '2026-11-08T06:30:00.000Z'
    project.handover.agreement.signedOn = '2026-10-09'
    project.handover.approvals.approvedOn = '2026-10-24'
  }
  const { times, planned } = timeline(row)
  const pm = userName(row.pm)
  const at = (key: EventKey) => times.get(key)!

  const complete = (step: StepId, when: string, by: string) => {
    project.steps[step] = { data: stepData(project, step, when, times, planned), savedAt: when, completedAt: when, completedBy: by }
    event(project, 'Stage done', `Stage ${stepById(step).code}: ${stepById(step).title}.`, by, when)
  }
  const sign = (checkpoint: 'cp1' | 'cp3' | 'cp4', when: string) => {
    const signer = checkpoint === 'cp3' ? QE : HEAD
    project.checkpoints[checkpoint] = { returns: [], requested: { at: plusDays(when, -1), by: pm, note: 'Ready for sign-off.' }, signedOff: { at: when, by: signer, note: 'Checked and approved.' } }
    event(project, 'Checkpoint signed off', `Checkpoint ${checkpoint.slice(2)}.`, signer, when)
  }
  let wir = 0
  let rec = 0
  for (const key of ORDER) {
    const when = times.get(key)
    if (!when) continue
    if (key === 'alloc') {
      project.allocation = { at: when, by: HEAD, note: 'Confirmed as named at the Architecture handover meeting.' }
      event(project, 'Project manager assigned', `${pm} confirmed as project manager.`, HEAD, when)
    } else if (key === 'cp1' || key === 'cp3' || key === 'cp4') sign(key, when)
    else if (key === 'start') {
      project.construction.startedAt = when
      project.construction.startedBy = pm
      event(project, 'Construction started', `The contractor (${row.contractor}) started work on site.`, pm, when)
    } else if (key === 'warranty') {
      const startsOn = project.steps.s13!.data.handedOverOn
      project.warranty = { startsOn, endsOn: warrantyEnds(startsOn), contact: 'KENNIX Customer Support, +91 172 400 2200', register: `Warranty-register-${suffix}.pdf`, by: pm, at: when }
      event(project, 'Warranty support active', `Defect liability period ${startsOn} to ${project.warranty.endsOn}.`, pm, when)
    } else if (key.includes(':')) {
      const [stage, step] = key.split(':') as [ConstructionStageId, StageEvent]
      project.construction.stages[stage] ??= { inspections: [], milestone: {} }
      const record = project.construction.stages[stage]!
      const title = CONSTRUCTION_STAGES.find(item => item.id === stage)!.title
      if (step === 'start') {
        record.startedAt = when
        record.startedBy = pm
        event(project, 'Stage started', `${title} started.`, pm, when)
        constructionLogs(project, stage, when, pm)
      } else if (step === 'wir') {
        wir += 1
        record.works = Object.fromEntries(stageWorks(stage).map(item => [item.key, { doneOn: day(plusDays(when, -1)), by: pm, at: plusDays(when, -1) }]))
        record.inspections.push({ id: seq('WIR', wir), requestedAt: when, requestedBy: pm, workCompletedOn: day(when), internalQc: { by: `Contractor QC (${row.contractor})`, notes: 'Checked against the GFC drawings, the ITP and the hold points.' }, photos: `${stage}-completed.jpg` })
        event(project, 'Inspection requested', `${seq('WIR', wir)}: ${title} completed; the contractor's internal check is done (Level 1).`, pm, when)
      } else if (step === 'clear') {
        if (row.ncrAt === stage) {
          const ncr = failInspection(project, stage, plusDays(record.inspections.at(-1)!.requestedAt, 0.2), { C1: 'Plaster thickness uneven on the north wall; hollow patches in two rooms.' }, 'Hack and redo the hollow patches; check the thickness with a 2 m straight edge.', day(plusDays(when, 1)))
          ncr.rectified = { at: plusDays(when, -0.6), by: pm, notes: 'Hollow patches hacked and re-plastered; thickness checked.', photos: 'plaster-rectified.jpg' }
          wir += 1
          record.inspections.push({ id: seq('WIR', wir), requestedAt: plusDays(when, -0.6), requestedBy: pm, workCompletedOn: day(when), reinspectionOf: ncr.id, internalQc: { by: row.contractor, notes: ncr.rectified.notes }, photos: ncr.rectified.photos })
          ncr.closed = { at: when, by: QE }
          event(project, 'Rectified', `${ncr.id}: ${ncr.rectified.notes} Reinspection requested (${seq('WIR', wir)}).`, pm, ncr.rectified.at)
        }
        const inspection = record.inspections.at(-1)!
        const structural = stage === 'foundation' || stage === 'structure'
        inspection.result = { at: when, by: QE, answers: Object.fromEntries(stageChecklist(stage).map(item => [item.key, { answer: 'Yes' as const, comment: '' }])), consultant: structural ? 'Er. Mohan Lal, StruCheck Consultants (Level 3)' : '', testReports: TESTS[stage] ? `${stage}-test-report.pdf` : '', outcome: 'Cleared' }
        record.cleared = { at: when, by: QE }
        event(project, 'Quality clearance issued', `Checkpoint 2 for ${title} (${inspection.id}).`, QE, when)
        // The clearance requests the customer's milestone payment; Finance collects it (CRM corrections 2).
        rec += 1
        record.milestone.recommended = { at: when, by: QE, amount: milestoneAmount(project, stage), note: 'Requested when the stage was cleared', reference: seq('REC', rec) }
        event(project, 'Payment requested', `${title}: the customer’s ${CONSTRUCTION_STAGES.find(item => item.id === stage)!.percent}% payment is requested; Finance collects it.`, QE, when)
      } else if (step === 'rec') {
        // Kept for the timeline: the payment is requested at the clearance now.
      } else {
        record.milestone.received = { at: when, reference: `NEFT-HDFC-${suffix}-${String(rec).padStart(2, '0')}`, recordedBy: FINANCE, amount: record.milestone.recommended!.amount }
        event(project, 'Payment confirmed by Finance', `${title}: Finance confirmed the customer’s payment.`, FINANCE, when)
      }
    } else {
      const step = key as StepId
      if (step === 's3a') addRisks(project, when, pm)
      if (step === 's3b') complete(step, when, QE)
      else if (step === 's9') complete(step, when, QE)
      else if (step === 's12a') {
        const money = moneySummary(project)
        project.settlements.push({ id: id('PAY'), amount: money.balance, reference: `NEFT-HDFC-${suffix}-FS`, paidAt: plusDays(when, -1), recordedBy: FINANCE })
        complete(step, when, FINANCE)
        // The Finance Manager signs the NOC (no dues) after the reconciliation; checkpoint 4 waits for it.
        const signedAt = plusDays(when, 0.1)
        project.noc = { number: project.journeyId.replace('KX-', 'KX-NOC-'), signedBy: FINANCE_MANAGER, signedAt, remarks: 'No dues: every payment received.' }
        event(project, 'NOC signed by Finance', `${project.noc.number}: project completion and release certificate (no dues).`, FINANCE_MANAGER, signedAt)
      } else complete(step, when, pm)
      if (step === 's10' && times.get('s9')) closedSnags(project, at('s9'), when)
    }
  }
  if (times.get('start')) project.communications.unshift({ id: id('COM'), at: plusDays(at('start'), 1), mode: 'Site visit', summary: 'Bhoomi pujan at the site with the customer and the contractor; schedule explained.', by: pm })
  if (times.get('s2')) project.communications.unshift({ id: id('COM'), at: at('s2'), mode: 'Meeting', summary: 'Kickoff meeting: scope, schedule, reporting and contacts agreed.', by: pm })
  row.partial?.(project, times)
  project.comments = [{ id: id('CMT'), text: `Handover meeting with ${row.architect}: ${row.packageType} package, ${row.builtUpArea} ${row.floors}, contractor ${row.contractor}.`, author: userName(row.pm), createdAt: plusDays(row.receivedAt, 0.05) }]
  project.activities.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return project
}

function addRisks(project: Project, at: string, pm: string) {
  project.risks.push(
    { id: 'RISK-001', risk: 'Monsoon delays to the foundation and slab work', impact: 'High', likelihood: 'Medium', mitigation: 'Plan the foundation before July; keep tarpaulins and dewatering pumps on site.', owner: pm, status: 'Open', createdAt: at },
    { id: 'RISK-002', risk: 'Steel and cement price rise', impact: 'Medium', likelihood: 'Medium', mitigation: 'Contractor locks the rates for the first two stages.', owner: project.handover.contractor, status: 'Open', createdAt: at },
  )
}

/** What a construction stage leaves in the registers: a material approval, a weekly report, a test, a customer update. */
function constructionLogs(project: Project, stage: ConstructionStageId, at: string, pm: string) {
  const [material, specification, quantity] = MATERIALS[stage]
  const title = CONSTRUCTION_STAGES.find(item => item.id === stage)!.title
  const n = project.materials.length + 1
  project.materials.unshift({ id: seq('MIR', n), material, specification, quantity, supplier: 'Approved vendor (contractor)', deliveredOn: day(plusDays(at, -1)), raisedBy: pm, raisedAt: plusDays(at, -1), decision: { status: 'Approved', at: plusDays(at, -0.8), by: QE, note: 'As per the specification.', testReport: '' } })
  project.reports.unshift({ id: seq('WPR', project.reports.filter(item => item.type === 'WPR').length + 1), type: 'WPR', date: day(plusDays(at, 6)), stage, workDone: `${title}: work under way as per the baseline schedule.`, manpower: 18, issues: '', photos: `${stage}-week-1.jpg`, sharedWithCustomer: true, by: pm, createdAt: plusDays(at, 6) })
  project.reports.unshift({ id: seq('DPR', project.reports.filter(item => item.type === 'DPR').length + 1), type: 'DPR', date: day(plusDays(at, 1)), stage, workDone: `${title} started; materials checked in.`, manpower: 14, issues: '', photos: '', sharedWithCustomer: false, by: pm, createdAt: plusDays(at, 1) })
  if (stage === 'structure' || stage === 'flooring') project.reports.unshift({ id: seq('MPR', project.reports.filter(item => item.type === 'MPR').length + 1), type: 'MPR', date: day(plusDays(at, 25)), stage, workDone: `Month summary: ${title} progressing; planned vs actual updated.`, manpower: 20, issues: '', photos: `${stage}-month.pdf`, sharedWithCustomer: true, by: pm, createdAt: plusDays(at, 25) })
  if (TESTS[stage]) project.tests.unshift({ id: seq('TR', project.tests.length + 1), test: TESTS[stage]!, stage, sampledOn: day(plusDays(at, 3)), lab: 'Punjab Testing Labs, Mohali', result: 'Pass', report: `${stage}-test-report.pdf`, notes: '', by: QE, createdAt: plusDays(at, 3) })
  if (stage === 'structure') project.safety.unshift({ id: seq('SO', project.safety.length + 1), observation: 'Two workers on the slab edge without harness.', severity: 'High', raisedOn: day(plusDays(at, 9)), raisedBy: QE, closed: { at: plusDays(at, 9.2), by: pm, action: 'Work stopped; harnesses and edge protection provided; toolbox talk held.' } })
  project.communications.unshift({ id: id('COM'), at: plusDays(at, 6), mode: 'WhatsApp', summary: `Weekly report shared: ${title} started.`, by: pm })
}

/** Projects at Architecture stage 14: they arrive once the joint handover meeting is held. */
const incoming: IncomingProject[] = [
  {
    journeyId: 'KX-2026-000147', reference: 'KX-PR-2026-000147',
    customer: { name: 'Devinder Grewal', mobile: '+91 9876500147', email: 'devinder.grewal@example.com', location: 'Mullanpur', city: 'New Chandigarh', state: 'Punjab', pincode: '140901' },
    architect: 'Farhan Siddiqui', contractor: shivalik, packageType: 'Ultra Luxury', finalQuotationNumber: 'FQ-000147', readySince: '2026-11-14T11:30:00.000Z',
    note: 'Construction readiness (Architecture checkpoint 4) signed off; the joint handover meeting with the architect, the contractor and the project manager is next.',
  },
]

export function createInitialState(): ProjectManagementState {
  counter = 0
  return {
    projects: rows.map(buildProject).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
    incoming: structuredClone(incoming),
  }
}

/** The Architecture demo journeys this demo continues. */
export const ARCHITECTURE_DEMO_JOURNEYS = ['KX-2026-000139', 'KX-2026-000147']
