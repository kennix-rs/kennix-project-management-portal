import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { Role } from '../types'

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))

/**
 * The preview runs on a demo clock so the sample data always looks current: it starts at
 * Monday 16 Nov 2026, 10:00 IST (the same as the Sales and Architecture previews) and moves forward
 * with real time.
 */
export const REFERENCE_NOW = new Date('2026-11-16T10:00:00+05:30')
const pageLoadedAt = Date.now()
/** On the backend (VITE_DATA_MODE=api) the clock is the real time, which the backend checks dates against. */
const REAL_TIME = import.meta.env.VITE_DATA_MODE === 'api'
export function now() {
  return REAL_TIME ? new Date() : new Date(REFERENCE_NOW.getTime() + (Date.now() - pageLoadedAt))
}

export function formatDate(value?: string, includeTime = true) {
  if (!value) return 'Not set'
  const date = new Date(value.length === 10 ? `${value}T12:00:00+05:30` : value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
    ...(includeTime && value.length !== 10 ? { hour: 'numeric', minute: '2-digit' } : {}),
  }).format(date)
}

export function formatINR(amount: number) {
  const sign = amount < 0 ? '−' : ''
  const value = Math.abs(amount)
  if (value >= 1_00_00_000) return `${sign}₹${(value / 1_00_00_000).toFixed(2).replace(/\.?0+$/, '')} Cr`
  if (value >= 1_00_000) return `${sign}₹${(value / 1_00_000).toFixed(2).replace(/\.?0+$/, '')} L`
  return `${sign}₹${value.toLocaleString('en-IN')}`
}

/** Whole rupees from what was typed ("2,45,00,000", "₹ 2450000"). */
export function parseAmount(value: string | undefined) {
  const amount = Number((value ?? '').replace(/[^\d.]/g, ''))
  return Number.isFinite(amount) ? Math.round(amount) : 0
}

/** `datetime-local` input value ↔ ISO string. */
export function toLocalInput(value?: string) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}
export function fromLocalInput(value: string) {
  return value ? new Date(value).toISOString() : ''
}

/** Today's date (YYYY-MM-DD) on the demo clock, in IST. */
export function today(at: Date = now()) {
  return new Date(at.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10)
}

/** A YYYY-MM-DD date or an ISO time, as a time (dates count as noon IST). */
export function timeOf(value: string) {
  return new Date(value.length === 10 ? `${value}T12:00:00+05:30` : value).getTime()
}

export function isValidDate(value: string | undefined) {
  return !!value && !Number.isNaN(timeOf(value))
}

export function daysBetween(from: string, to: Date = now()) {
  return Math.max(0, Math.floor((to.getTime() - timeOf(from)) / 86_400_000))
}

/** Signed whole days from `a` to `b` (YYYY-MM-DD or ISO). */
export function dayDiff(a: string, b: string) {
  return Math.round((timeOf(b) - timeOf(a)) / 86_400_000)
}

export function addMonths(date: string, months: number) {
  const [year, month, day] = date.slice(0, 10).split('-').map(Number)
  const result = new Date(Date.UTC(year, month - 1 + months, day))
  return result.toISOString().slice(0, 10)
}

export function addDays(date: string, days: number) {
  return new Date(timeOf(date) + days * 86_400_000 + 5.5 * 3600_000).toISOString().slice(0, 10)
}

export function roleLabel(role: Role) {
  return ({ project_manager: 'Project Manager', quality_engineer: 'Quality Engineer', head: 'Head of Project Management' } as const)[role]
}

/** KX-2026-000139 → KX-PR-2026-000139 (DOMAIN.md §3: the journey ID with the team code inserted). */
export function teamReference(teamCode: 'PR', journeyId: string) {
  return journeyId.replace(/^KX-/, `KX-${teamCode}-`)
}

/** Next ID in a project's own series: SN-001, NCR-002… */
export function nextNumber(prefix: string, existing: { id: string }[]) {
  const highest = existing.reduce((max, item) => Math.max(max, Number(item.id.match(/(\d+)$/)?.[1] ?? 0)), 0)
  return `${prefix}-${String(highest + 1).padStart(3, '0')}`
}

let sequence = 0
/** Unique enough IDs for the preview's local data. */
export function makeId(prefix: string) {
  sequence += 1
  return `${prefix}-${Date.now().toString(36)}${sequence.toString(36)}`
}

/** Amounts in an activity are Finance's (CRM corrections 2): the team sees "₹ (with Finance)" instead. */
export function hideMoney(text: string) {
  return text.replace(/₹\s?[\d,]+(?:\.\d+)?(?:\s?(?:Cr|L|lakh|crore)\b)?/g, '₹ (with Finance)')
}
