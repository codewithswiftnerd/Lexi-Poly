import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { fieldErrors } from '../api/client'
import { useAuth } from '../context/AuthContext'
import Button from '../components/ui/Button'
import { TextInput } from '../components/ui/Field'
import { Alert } from '../components/ui/misc'

function safeNext(value) {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/'
}

function AuthCard({ title, subtitle, children, footer }) {
  return (
    <div className="container-page flex justify-center py-12 sm:py-20">
      <div className="w-full max-w-md">
        <h1 className="text-center text-3xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-2 text-center text-ink-muted">{subtitle}</p>}
        <div className="card mt-8 p-6 sm:p-8">{children}</div>
        {footer && <p className="mt-6 text-center text-sm text-ink-muted">{footer}</p>}
      </div>
    </div>
  )
}

export function Login() {
  const { login, user } = useAuth()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = safeNext(params.get('next'))
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={next} replace />

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(form.email.trim(), form.password)
      navigate(next, { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Log in to contribute or manage your account."
      footer={<>New to Lexi-Poly? <Link to={`/register${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-medium text-forest-700 hover:underline">Create an account</Link></>}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <TextInput label="Email address" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <TextInput label="Password" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <Button type="submit" className="w-full" loading={busy} disabled={!form.email || !form.password}>Log in</Button>
      </form>
    </AuthCard>
  )
}

export function Register() {
  const { register, user } = useAuth()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = safeNext(params.get('next'))
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={next} replace />
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const validate = () => {
    const v = {}
    if (!form.first_name.trim()) v.first_name = 'First name is required.'
    if (!form.last_name.trim()) v.last_name = 'Last name is required.'
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) v.email = 'Enter a valid email address.'
    if (form.password.length < 8) v.password = 'Use at least 8 characters.'
    if (form.confirm !== form.password) v.confirm = 'Passwords do not match.'
    return v
  }

  const submit = async (e) => {
    e.preventDefault()
    const v = validate()
    setErrors(v)
    setError('')
    if (Object.keys(v).length) return
    setBusy(true)
    try {
      await register({ first_name: form.first_name.trim(), last_name: form.last_name.trim(), email: form.email.trim(), password: form.password })
      navigate(next, { replace: true })
    } catch (err) {
      const fe = fieldErrors(err)
      setErrors(fe)
      if (!Object.keys(fe).length || fe.non_field_errors) setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard
      title="Create an account"
      subtitle="Anyone can browse the dictionary. An account lets you apply to contribute."
      footer={<>Already have an account? <Link to={`/login${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-medium text-forest-700 hover:underline">Log in</Link></>}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="First name" autoComplete="given-name" required value={form.first_name} onChange={set('first_name')} error={errors.first_name} />
          <TextInput label="Last name" autoComplete="family-name" required value={form.last_name} onChange={set('last_name')} error={errors.last_name} />
        </div>
        <TextInput label="Email address" type="email" autoComplete="email" required value={form.email} onChange={set('email')} error={errors.email} />
        <TextInput label="Password" type="password" autoComplete="new-password" required value={form.password} onChange={set('password')} error={errors.password} hint="At least 8 characters; avoid common passwords." />
        <TextInput label="Confirm password" type="password" autoComplete="new-password" required value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
        <Button type="submit" className="w-full" loading={busy}>Create account</Button>
      </form>
    </AuthCard>
  )
}
