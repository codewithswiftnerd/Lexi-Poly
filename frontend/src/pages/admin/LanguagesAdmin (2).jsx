import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, fieldErrors } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useFetch } from '../../hooks/useFetch'
import { invalidateDialects } from '../../hooks/useDialects'
import Button from '../../components/ui/Button'
import Modal, { ConfirmDialog } from '../../components/ui/Modal'
import { Checkbox, SelectInput, TextArea, TextInput } from '../../components/ui/Field'
import { AdminPage } from '../../components/admin/kit'
import { Badge, EmptyState, ErrorState, Spinner } from '../../components/ui/misc'
import { plural } from '../../lib/format'

const CLUSTER_EMPTY = { name: '', slug: '', region: '', description: '', display_order: 0, is_active: true }
const DIALECT_EMPTY = { name: '', slug: '', cluster: '', region: '', description: '', alphabet: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', display_order: 0, is_active: true, is_public: true }

export default function LanguagesAdmin() {
  const toast = useToast()
  const { data, loading, error, reload } = useFetch(() => api.get('/admin/clusters/'), [])
  const [editor, setEditor] = useState(null) // { kind: 'cluster'|'dialect', form, id? }
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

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
    if (kind === 'dialect' && !form.cluster) v.cluster = 'Choose the language it belongs to.'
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
      toast(`${kind === 'cluster' ? 'Language' : 'Dialect'} saved`)
      setEditor(null)
      reload()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast(err.message, 'error')
    } finally { setBusy(false) }
  }

  const remove = async () => {
    const { kind, id } = editor
    setBusy(true)
    try {
      await api.del(`${kind === 'cluster' ? '/admin/clusters/' : '/admin/dialects/'}${id}/`)
      invalidateDialects()
      toast('Deleted')
      setEditor(null)
      reload()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false); setConfirmDelete(false) }
  }

  const f = editor?.form
  return (
    <AdminPage
      title="Languages" help="A language, such as Bidayuh, holds its dialects. Every dialect has its own dictionary."
      actions={<Button variant="secondary" className="h-11" onClick={() => open('cluster')}>Add a language</Button>}
    >
      {loading && !data && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data?.length === 0 && <EmptyState title="No languages yet">Add a language first, then its dialects.</EmptyState>}
      <div className="space-y-10">
        {data?.map((c) => (
          <section key={c.id}>
            <header className="flex flex-wrap items-center justify-between gap-3 pb-3">
              <div>
                <h2 className="text-2xl font-semibold">{c.name} {!c.is_active && <Badge status="archived" className="ml-1 align-middle">Hidden</Badge>}</h2>
                {c.region && <p className="text-[15px] text-ink-muted">{c.region}</p>}
              </div>
              <div className="flex gap-2 max-sm:-ml-4">
                <Button variant="ghost" onClick={() => open('cluster', c)}>Edit language</Button>
                <Button onClick={() => open('dialect', null, c.id)}>Add a dialect</Button>
              </div>
            </header>
            <ul className="divide-y divide-line border-y border-line">
              {c.dialects.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-5">
                  <div>
                    <p className="font-serif text-lg font-semibold">{d.name} {!d.is_active && <Badge status="archived" className="ml-1 font-sans">Hidden</Badge>}{d.is_public === false && <Badge status="neutral" className="ml-1 font-sans">Private library</Badge>}</p>
                    <p className="text-[15px] text-ink-muted">{plural(d.entry_count, 'published word')}</p>
                  </div>
                  <div className="flex flex-wrap gap-1 max-sm:-ml-4">
                    <Button as={Link} to={`/admin/entries?dialect=${d.slug}`} variant="ghost">Words</Button>
                    <Button as={Link} to={`/admin/export?dialect=${d.slug}`} variant="ghost">Export</Button>
                    <Button variant="secondary" onClick={() => open('dialect', d)}>Edit</Button>
                  </div>
                </li>
              ))}
              {c.dialects.length === 0 && <li className="py-5 text-[15px] text-ink-muted">No dialects yet. Add the first one.</li>}
            </ul>
          </section>
        ))}
      </div>

      <Modal
        open={Boolean(editor)} onClose={() => setEditor(null)}
        title={`${editor?.id ? 'Edit' : 'Add'} ${editor?.kind === 'cluster' ? 'language' : 'dialect'}`}
        footer={(
          <>
            {editor?.id && <Button variant="danger-ghost" className="mr-auto" onClick={() => setConfirmDelete(true)} disabled={busy}>Delete</Button>}
            <Button variant="secondary" onClick={() => setEditor(null)} disabled={busy}>Cancel</Button>
            <Button onClick={save} loading={busy}>Save</Button>
          </>
        )}
      >
        {f && (
          <div className="space-y-4">
            {editor.kind === 'dialect' && (
              <SelectInput label="Language" required value={f.cluster} onChange={set('cluster')} error={errors.cluster}>
                <option value="">Select…</option>
                {data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </SelectInput>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput label="Name" required value={f.name} onChange={set('name')} error={errors.name} placeholder={editor.kind === 'cluster' ? 'e.g. Bidayuh' : 'e.g. Bidayuh Jagoi'} />
              <TextInput label="Web address name" value={f.slug} onChange={set('slug')} error={errors.slug} hint="The end of its web address. Leave empty to use the name." />
            </div>
            <TextInput label="Region" value={f.region} onChange={set('region')} error={errors.region} />
            <TextArea label="Description" rows={3} value={f.description} onChange={set('description')} error={errors.description} />
            {editor.kind === 'dialect' && (
              <TextInput label="Alphabet" value={f.alphabet} onChange={set('alphabet')} error={errors.alphabet} hint="The letters above the word list, in order and without spaces." />
            )}
            <div className="grid items-end gap-4 sm:grid-cols-2">
              <TextInput label="Position in lists" type="number" value={f.display_order} onChange={set('display_order')} error={errors.display_order} />
              <Checkbox label="Show on the website" checked={f.is_active} onChange={set('is_active')} />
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
      <ConfirmDialog
        open={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={remove} loading={busy} danger
        title={`Delete ${editor?.form.name || ''}?`} confirmLabel="Delete" message="This cannot be undone. It only works when it has no words or dialects. Otherwise, hide it instead."
      />
    </AdminPage>
  )
}
