import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, ClipboardCheck, Eye, EyeOff, HardHat, KeyRound, LockKeyhole } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { Button, Field } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { PASSWORD, previewUsers } from '../data/fixtures'
import type { User } from '../types'

const schema = z.object({ email: z.email('Enter a valid Kennix email'), password: z.string().min(1, 'Password is required') })
type FormData = z.infer<typeof schema>

export function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema), defaultValues: { email: previewUsers[0].email, password: PASSWORD },
  })
  if (user) return <Navigate to="/home" replace/>
  const submit = async (data: FormData) => {
    setError('')
    if (!(await login(data.email, data.password))) { setError('Email or password is incorrect. Use one of the preview accounts below.'); return }
    navigate('/home')
  }
  const choose = (account: User) => { setValue('email', account.email); setValue('password', PASSWORD); setError('') }
  return <main className="min-h-screen bg-[#eef3f6] lg:grid lg:grid-cols-[1.05fr_.95fr]">
    <section className="relative hidden overflow-hidden bg-[#10243e] p-12 text-white lg:flex lg:flex-col lg:justify-between">
      <div className="absolute -right-36 top-20 h-96 w-96 rounded-full bg-teal-500/10 blur-3xl"/><div className="absolute -bottom-20 left-20 h-72 w-72 rounded-full bg-amber-400/10 blur-3xl"/>
      <div className="relative flex items-center gap-3"><div className="brand-mark brand-mark-lg"><img src="/kennix-mark.png" alt=""/></div><div><strong className="block tracking-[.2em]">KENNIX</strong><span className="text-xs text-slate-400">Homes built on clarity</span></div></div>
      <div className="relative max-w-xl">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-teal-300">Quality &amp; Project Management workspace</p>
        <h1 className="mt-5 text-5xl font-semibold leading-[1.08] tracking-tight">From the handover<br/><span className="text-teal-300">to the keys in the customer’s hand.</span></h1>
        <p className="mt-6 max-w-lg text-lg leading-8 text-slate-300">Take every project from the Architecture handover through planning, site readiness, stage-by-stage construction with quality hold points, snags, the customer walkthrough, the final handover and warranty support.</p>
        <div className="mt-10 grid grid-cols-3 gap-4">
          <Benefit icon={<HardHat/>} value="14 stages" label="from handover to warranty"/>
          <Benefit icon={<ClipboardCheck/>} value="11 hold points" label="three-level quality control"/>
          <Benefit icon={<KeyRound/>} value="4 checkpoints" label="to a clean handover"/>
        </div>
      </div>
      <p className="relative text-xs text-slate-500">Kennix internal system · Authorised team members only</p>
    </section>
    <section className="flex min-h-screen items-center justify-center p-5 sm:p-10">
      <div className="w-full max-w-lg">
        <div className="mb-8 flex items-center gap-3 lg:hidden"><img src="/kennix-logo.png" alt="KENNIX Real Estate" className="h-12 w-auto"/><span className="border-l border-slate-300 pl-3 text-sm font-semibold text-slate-600">Quality &amp; Project Management</span></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_18px_60px_rgba(15,36,62,.09)] sm:p-8">
          <div className="mb-7"><div className="mb-5 grid h-11 w-11 place-items-center rounded-xl bg-teal-50 text-teal-700"><LockKeyhole size={22}/></div><h2 className="text-2xl font-bold tracking-tight text-slate-950">Welcome back</h2><p className="mt-2 text-sm text-slate-600">Sign in to your Kennix project management workspace.</p></div>
          <form onSubmit={handleSubmit(submit)} className="space-y-4">
            <Field label="Work email" error={errors.email?.message} required><input autoComplete="username" {...register('email')}/></Field>
            <Field label="Password" error={errors.password?.message} required><div className="relative"><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" className="pr-11" {...register('password')}/><button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></Field>
            {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
            <Button className="w-full" disabled={isSubmitting}>Sign in <ArrowRight size={16}/></Button>
          </form>
          <div className="my-7 flex items-center gap-3 text-[10px] font-bold uppercase tracking-wider text-slate-400"><span className="h-px flex-1 bg-slate-200"/>Preview accounts<span className="h-px flex-1 bg-slate-200"/></div>
          <div className="grid gap-2 sm:grid-cols-2">{previewUsers.map(account => <button key={account.id} type="button" onClick={() => choose(account)} className="rounded-lg border border-slate-200 p-3 text-left transition hover:border-teal-300 hover:bg-teal-50/50"><strong className="block text-xs text-slate-800">{account.name}</strong><span className="mt-1 block text-[10px] text-slate-500">{account.title}</span></button>)}</div>
          <p className="mt-5 rounded-lg bg-slate-50 p-3 text-center text-xs text-slate-500">Common password: <strong className="font-mono text-slate-700">{PASSWORD}</strong></p>
        </div>
      </div>
    </section>
  </main>
}

function Benefit({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return <div className="border-l border-white/15 pl-4"><span className="text-teal-300">{icon}</span><strong className="mt-3 block text-sm">{value}</strong><span className="mt-1 block text-xs leading-5 text-slate-400">{label}</span></div>
}
