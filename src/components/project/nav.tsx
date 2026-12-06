import { createContext, useContext } from 'react'

/** Where a “Still needed” item is done when it isn’t on the form itself: a section on one of the project’s tabs. */
export type MissingTarget = { tab: 'stages' | 'construction' | 'quality' | 'changes'; section: string; action: string }

const TARGETS: [RegExp, MissingTarget][] = [
  [/Project Risk Register/, { tab: 'changes', section: 'pm-risks', action: 'Add a risk' }],
  [/change request/i, { tab: 'changes', section: 'pm-changes', action: 'Go to change requests' }],
  [/customer escalation/i, { tab: 'changes', section: 'pm-escalations', action: 'Go to escalations' }],
  [/non-conformance/i, { tab: 'quality', section: 'pm-ncrs', action: 'Go to NCRs' }],
  [/snag|customer’s defects/i, { tab: 'quality', section: 'pm-snags', action: 'Go to the snag list' }],
  [/safety observation/i, { tab: 'quality', section: 'pm-safety', action: 'Go to safety observations' }],
  [/Milestone payments still to receive/, { tab: 'construction', section: 'pm-construction', action: 'Record the payments' }],
]

export function missingTarget(item: string): MissingTarget | null {
  return TARGETS.find(([pattern]) => pattern.test(item))?.[1] ?? null
}

/** Opens a target: scrolls to the section if it is on screen already (the risk register inside stage 3A,
 *  the snag list inside stage 10), otherwise switches to its tab first. */
export const ProjectNav = createContext<((target: MissingTarget) => void) | null>(null)
export const useProjectNav = () => useContext(ProjectNav)

export function scrollToSection(id: string) {
  const element = document.getElementById(id)
  if (!element) return false
  element.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  element.querySelector<HTMLElement>('input:not([disabled]), select:not([disabled]), textarea:not([disabled])')?.focus({ preventScroll: true })
  return true
}
