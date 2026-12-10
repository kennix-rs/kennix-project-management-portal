import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { LoginLayout } from '../components/LoginLayout'
import { Button, Field } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'

const schema = z.object({ email: z.email('Enter a valid Kennix email'), password: z.string().min(1, 'Password is required') })
type FormData = z.infer<typeof schema>

export function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema), defaultValues: { email: '', password: '' },
  })
  if (user) return <Navigate to="/home" replace/>
  const submit = async (data: FormData) => {
    setError('')
    if (!(await login(data.email, data.password))) { setError('Email or password is incorrect.'); return }
    navigate('/home')
  }
  return <LoginLayout portal="Quality &amp; Project Management" title="Welcome back" subtitle="Sign in to your Kennix project management workspace.">
    <form onSubmit={handleSubmit(submit)} className="space-y-4">
      <Field label="Work email" error={errors.email?.message} required><input autoComplete="username" {...register('email')}/></Field>
      <Field label="Password" error={errors.password?.message} required><div className="relative"><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" className="pr-11" {...register('password')}/><button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></Field>
      {error && <div role="alert" className="login-error">{error}</div>}
      <Button className="login-submit" disabled={isSubmitting}>{isSubmitting ? 'Signing in…' : <>Sign in <ArrowRight size={16}/></>}</Button>
    </form>
  </LoginLayout>
}
