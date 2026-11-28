import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BookOpen, LogOut, ShieldCheck } from 'lucide-react'
import { api, fieldErrors, setToken } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Button from '../components/ui/Button'
import { TextArea, TextInput } from '../components/ui/Field'
import { Badge, PageHeader } from '../components/ui/misc'
import { formatDate } from '../lib/format'

export default function Profile() {
  const { user, setUser, logout, isAdmin, isContributor } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [pw, setPw] = useState({ current_password: '', new_password: '' })
  const [pwErrors, setPwErrors] = useState({})
  const [pwSaving, setPwSaving] = useState(false)

  useEffect(() => {
    if (user) {
      setForm({
        first_name: user.first_name, last_name: user.last_name,
        phone_number: user.profile?.phone_number || '', village: user.profile?.village || '',
        district: user.profile?.district || '', state: user.profile?.state || '', bio: user.profile?.bio || '',
      })
    }
  }, [user])

  if (!form) return null
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const save = async (e) => {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    try {
      setUser(await api.patch('/auth/me/', form))
      toast('Profile saved')
    } catch (err) {
      setErrors(fieldErrors(err))
      toast(err.message, 'error')
    } finally { setSaving(false) }
  }

  const changePassword = async (e) => {
    e.preventDefault()
    setPwSaving(true)
    setPwErrors({})
    try {
      const data = await api.post('/auth/change-password/', pw)
      setToken(data.token)
      setUser(data.user)
      setPw({ current_password: '', new_password: '' })
      toast('Password changed')
    } catch (err) {
      setPwErrors(fieldErrors(err))
      if (!Object.keys(fieldErrors(err)).length) toast(err.message, 'error')
    } finally { setPwSaving(false) }
  }

  const doLogout = async () => { await logout(); navigate('/') }
  const role = user.profile?.role

  return (
    <div className="container-page max-w-4xl py-10 sm:py-14">
      <PageHeader
        kicker="Account"
        title={user.full_name || user.email}
        subtitle={`${user.email} · Joined ${formatDate(user.date_joined)}`}
        actions={<Button variant="secondary" onClick={doLogout}><LogOut className="h-4 w-4" /> Log out</Button>}
      />

      <div className="mb-8 grid gap-3 sm:grid-cols-3">
        <div className="card p-4">
          <p className="text-xs uppercase tracking-wider text-ink-faint">Role</p>
          <p className="mt-1 font-medium capitalize">{role === 'admin' ? 'Administrator' : role}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs uppercase tracking-wider text-ink-faint">Contributor application</p>
          <p className="mt-1">{user.contributor_application_status ? <Badge status={user.contributor_application_status} /> : <Link to="/contribute" className="font-medium text-forest-700 hover:underline">Apply now</Link>}</p>
        </div>
        <div className="card flex flex-col justify-center gap-2 p-4">
          {isContributor && <Link to="/workspace" className="inline-flex items-center gap-2 font-medium text-forest-700 hover:underline"><BookOpen className="h-4 w-4" /> My workspace</Link>}
          {isAdmin && <Link to="/admin" className="inline-flex items-center gap-2 font-medium text-forest-700 hover:underline"><ShieldCheck className="h-4 w-4" /> Admin dashboard</Link>}
          {!isContributor && !isAdmin && <span className="text-sm text-ink-muted">Browse the dictionary freely.</span>}
        </div>
      </div>

      <form onSubmit={save} className="card space-y-5 p-6 sm:p-8">
        <h2 className="text-xl font-semibold">Personal details</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="First name" required value={form.first_name} onChange={set('first_name')} error={errors.first_name} />
          <TextInput label="Last name" required value={form.last_name} onChange={set('last_name')} error={errors.last_name} />
          <TextInput label="Phone number" value={form.phone_number} onChange={set('phone_number')} error={errors.phone_number} />
          <TextInput label="Village" value={form.village} onChange={set('village')} error={errors.village} />
          <TextInput label="District / division" value={form.district} onChange={set('district')} error={errors.district} />
          <TextInput label="State" value={form.state} onChange={set('state')} error={errors.state} />
        </div>
        <TextArea label="About you" value={form.bio} onChange={set('bio')} error={errors.bio} rows={3} />
        <div className="flex justify-end"><Button type="submit" loading={saving}>Save changes</Button></div>
      </form>

      <form onSubmit={changePassword} className="card mt-6 space-y-5 p-6 sm:p-8">
        <h2 className="text-xl font-semibold">Change password</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="Current password" type="password" autoComplete="current-password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} error={pwErrors.current_password} />
          <TextInput label="New password" type="password" autoComplete="new-password" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} error={pwErrors.new_password || pwErrors.non_field_errors} />
        </div>
        <div className="flex justify-end"><Button type="submit" variant="secondary" loading={pwSaving} disabled={!pw.current_password || pw.new_password.length < 8}>Update password</Button></div>
      </form>
    </div>
  )
}
