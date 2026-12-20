import { useEffect, useState } from 'react'
import { FileDown, FileSpreadsheet, FileText, FileType } from 'lucide-react'
import { api, downloadBlob } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useFetch } from '../../hooks/useFetch'
import Button from '../../components/ui/Button'
import DialectSelect from '../../components/DialectSelect'
import { Checkbox, Field, SelectInput } from '../../components/ui/Field'
import { PageHeader } from '../../components/ui/misc'

export default function Export() {
  const toast = useToast()
  const dialects = useFetch(() => api.get('/admin/dialects/'), [])
  const templates = useFetch(() => api.get('/admin/exports/templates/'), [])
  const [dialect, setDialect] = useState('')
  const [template, setTemplate] = useState('classic')
  const [images, setImages] = useState(true)
  const [dataStatus, setDataStatus] = useState('published')
  const [busy, setBusy] = useState('')

  useEffect(() => { if (!dialect && dialects.data?.length) setDialect(dialects.data[0].slug) }, [dialects.data, dialect])
  const selected = dialects.data?.find((d) => d.slug === dialect)

  const run = async (kind, path, params) => {
    setBusy(kind)
    try {
      downloadBlob(await api.download(path, params))
      toast('Download started')
    } catch (err) { toast(err.message, 'error') } finally { setBusy('') }
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="Export" subtitle="Generate a printable dictionary (PDF or Word) or download the raw data for a dialect." />
      <div className="card mb-6 p-6">
        <Field label="Dialect" required>
          <DialectSelect dialects={dialects.data || []} value={dialect} onChange={setDialect} allowAll={false} aria-label="Dialect" />
        </Field>
        {selected && <p className="mt-2 text-sm text-ink-muted">{selected.entry_count} published {selected.entry_count === 1 ? 'entry' : 'entries'}</p>}
      </div>

      <section className="card mb-6 p-6">
        <div className="mb-5 flex items-start gap-3">
          <FileText className="mt-0.5 h-5 w-5 text-forest-600" />
          <div>
            <h2 className="text-lg font-semibold">Dictionary PDF</h2>
            <p className="text-sm text-ink-muted">Published entries in alphabetical order with IPA, part of speech, definitions, examples and translations. IPA symbols are fully supported.</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput label="Template" value={template} onChange={(e) => setTemplate(e.target.value)}>
            {(templates.data || [{ key: 'classic', name: 'Classic two-column' }]).map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
          </SelectInput>
          <div className="flex items-end pb-2.5"><Checkbox label="Include images" checked={images} onChange={(e) => setImages(e.target.checked)} /></div>
        </div>
        {templates.data?.find((t) => t.key === template)?.description && <p className="mt-2 text-xs text-ink-muted">{templates.data.find((t) => t.key === template).description}</p>}
        <div className="mt-5 flex justify-end">
          <Button onClick={() => run('pdf', '/admin/exports/pdf/', { dialect, template, images: images ? 'true' : 'false' })} loading={busy === 'pdf'} disabled={!dialect || Boolean(busy)}>
            <FileDown className="h-4 w-4" /> Generate PDF
          </Button>
        </div>
      </section>

      <section className="card mb-6 p-6">
        <div className="mb-5 flex items-start gap-3">
          <FileType className="mt-0.5 h-5 w-5 text-forest-600" />
          <div>
            <h2 className="text-lg font-semibold">Dictionary in Word</h2>
            <p className="text-sm text-ink-muted">The same A to Z layout as an editable Word file, with a cover page and a back page. Use it to add front pages, a foreword and acknowledgements before printing.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Checkbox label="Include images" checked={images} onChange={(e) => setImages(e.target.checked)} />
          <Button onClick={() => run('docx', '/admin/exports/docx/', { dialect, images: images ? 'true' : 'false' })} loading={busy === 'docx'} disabled={!dialect || Boolean(busy)}>
            <FileDown className="h-4 w-4" /> Generate Word file
          </Button>
        </div>
      </section>

      <section className="card p-6">
        <div className="mb-5 flex items-start gap-3">
          <FileSpreadsheet className="mt-0.5 h-5 w-5 text-forest-600" />
          <div>
            <h2 className="text-lg font-semibold">Dictionary data</h2>
            <p className="text-sm text-ink-muted">CSV (opens in Excel) or JSON, including links to images and audio.</p>
          </div>
        </div>
        <SelectInput label="Entries" value={dataStatus} onChange={(e) => setDataStatus(e.target.value)} className="sm:w-64">
          <option value="published">Published only</option>
          <option value="submitted">Submitted (with reviewers)</option>
          <option value="reviewed">With editors</option>
          <option value="approved">Waiting for final approval</option>
          <option value="archived">Archived</option>
          <option value="all">All except drafts</option>
        </SelectInput>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => run('json', '/admin/exports/data/', { dialect, format: 'json', status: dataStatus })} loading={busy === 'json'} disabled={!dialect || Boolean(busy)}>Download JSON</Button>
          <Button variant="secondary" onClick={() => run('csv', '/admin/exports/data/', { dialect, format: 'csv', status: dataStatus })} loading={busy === 'csv'} disabled={!dialect || Boolean(busy)}>Download CSV</Button>
        </div>
      </section>
    </div>
  )
}
