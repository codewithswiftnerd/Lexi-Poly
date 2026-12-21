import { useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { api, fieldErrors } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useFetch } from '../../hooks/useFetch'
import { invalidateDialects } from '../../hooks/useDialects'
import Button from '../../components/ui/Button'
import Modal from '../../components/ui/Modal'
import { Checkbox, SelectInput, TextArea, TextInput } from '../../components/ui/Field'
import { Badge, EmptyState, ErrorState, PageHeader, Spinner } from '../../components/ui/misc'

const CLUSTER_EMPTY = { name: '', slug: '', region: '', description: '', display_order: 0, is_active: true }
const DIALECT_EMPTY = { name: '', slug: '', cluster: '', region: '', description: '', alphabet: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', display_order: 0, is_active: true, is_public: true }

export default function LanguagesAdmin() {
  const toast = useToast()
  const { data, loading, error, reload } = useFetch(() => api.get('/admin/clusters/'), [])
  const [editor, setEditor] = useState(null) // { kind: 'cluster'|'dialect', form, id? }
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  const open = (kind, item, clusterId) => {
    setErrors({})
    const base = kind === 'cluster' ? CLUSTER_EMPTY : DIALECT_EMPTY
    const form = item ? Object.fromEntries(Object.keys(base).map((k) => [k, item[k] ?? base[k]])) : { ...base, ...(clusterId ? { cluster: clusterId } : {}) }
    setEditor({ kind, form, id: item?.id })
  }
  const set = (k) => (e) => setEditor((ed) => ({ ...ed, form: { ...ed.form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value } }))

  const save = async () => {
    const { kind, form, id } = editor
    const v = {}
    if (!form.name.trim()) v.name = 'Name is required.'
    if (kind === 'dialect' && !form.cluster) v.cluster = 'Choose a language cluster.'
    if (form.slug && !/^[a-z0-9-]+$/.test(form.slug)) v.slug = 'Use lowercase letters, numbers and hyphens only.'
    setErrors(v)
    if (Object.keys(v).length) return
    setBusy(true)
    const path = kind === 'cluster' ? '/admin/clusters/' : '/admin/dialects/'
    const payload = { ...form, display_order: Number(form.display_order) || 0 }
    if (!payload.slug) delete payload.slug
    try {
      if (id) await api.patch(`${path}${id}/`, payload)
      else await api.post(path, payload)
      invalidateDialects()
      toast(`${kind === 'cluster' ? 'Language cluster' : 'Dialect'} saved`)
      setEditor(null)
      reload()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast(err.message, 'error')
    } finally { setBusy(false) }
  }

  const remove = async () => {
    const { kind, id } = editor
    if (!window.confirm('Delete permanently? This only works when nothing depends on it.')) return
    setBusy(true)
    try {
      await api.del(`${kind === 'cluster' ? '/admin/clusters/' : '/admin/dialects/'}${id}/`)
      invalidateDialects()
      toast('Deleted')
      setEditor(null)
      reload()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  const f = editor?.form
  return (
    <div>
      <PageHeader
        title="Languages & dialects"
        subtitle="Language clusters contain dialects; every dictionary entry belongs to one dialect. Inactive items are hidden from the public site."
        actions={<Button onClick={() => open('cluster')}><Plus className="h-4 w-4" /> Add language cluster</Button>}
      />
      {loading && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data?.length === 0 && <div className="card"><EmptyState title="No languages yet" /></div>}
      <div className="space-y-5">
        {data?.map((c) => (
          <section key={c.id} className="card">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <h2 className="text-xl font-semibold">{c.name} {!c.is_active && <Badge status="archived" className="ml-2 align-middle">Inactive</Badge>}</h2>
                <p className="text-sm text-ink-muted">{c.region || '—'} · /{c.slug}</p>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => open('cluster', c)}><Pencil className="h-4 w-4" /> Edit</Button>
                <Button variant="secondary" size="sm" onClick={() => open('dialect', null, c.id)}><Plus className="h-4 w-4" /> Add dialect</Button>
              </div>
            </header>
            <ul className="divide-y divide-line">
              {c.dialects.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <p className="font-medium">{d.name} {!d.is_active && <Badge status="archived" className="ml-1">Inactive</Badge>}{d.is_public === false && <Badge status="neutral" className="ml-1">Private</Badge>}</p>
                    <p className="text-sm text-ink-muted">/dictionary/{d.slug} · {d.entry_count} published</p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => open('dialect', d)}><Pencil className="h-4 w-4" /> Edit</Button>
                </li>
              ))}
              {c.dialects.length === 0 && <li className="px-5 py-4 text-sm text-ink-muted">No dialects yet.</li>}
            </ul>
          </section>
        ))}
      </div>

      <Modal
        open={Boolean(editor)} onClose={() => setEditor(null)}
        title={`${editor?.id ? 'Edit' : 'Add'} ${editor?.kind === 'cluster' ? 'language cluster' : 'dialect'}`}
        footer={(
          <>
            {editor?.id && <Button variant="danger-ghost" className="mr-auto" onClick={remove} disabled={busy}>Delete</Button>}
            <Button variant="secondary" onClick={() => setEditor(null)} disabled={busy}>Cancel</Button>
            <Button onClick={save} loading={busy}>Save</Button>
          </>
        )}
      >
        {f && (
          <div className="space-y-4">
            {editor.kind === 'dialect' && (
              <SelectInput label="Language cluster" required value={f.cluster} onChange={set('cluster')} error={errors.cluster}>
                <option value="">Select…</option>
                {data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </SelectInput>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput label="Name" required value={f.name} onChange={set('name')} error={errors.name} placeholder={editor.kind === 'cluster' ? 'e.g. Bidayuh' : 'e.g. Bidayuh Jagoi'} />
              <TextInput label="URL slug" value={f.slug} onChange={set('slug')} error={errors.slug} hint="Leave empty to generate from the name." />
            </div>
            <TextInput label="Region" value={f.region} onChange={set('region')} error={errors.region} />
            <TextArea label="Description" rows={3} value={f.description} onChange={set('description')} error={errors.description} />
            {editor.kind === 'dialect' && (
              <TextInput label="Alphabet (A–Z navigation)" value={f.alphabet} onChange={set('alphabet')} error={errors.alphabet} hint="Letters in display order, without separators." />
            )}
            <div className="grid items-end gap-4 sm:grid-cols-2">
              <TextInput label="Display order" type="number" value={f.display_order} onChange={set('display_order')} error={errors.display_order} />
              <Checkbox label="Active (visible to the public)" checked={f.is_active} onChange={set('is_active')} />
            </div>
            {editor.kind === 'dialect' && (
              <Checkbox
                label="Show its words to the public"
                description="Untick for a private library, for example one person documenting a dialect with no organisation behind it. Only its contributors and administrators can see the words."
                checked={f.is_public} onChange={set('is_public')}
              />
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
