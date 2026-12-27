import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, downloadBlob } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useFetch } from '../../hooks/useFetch'
import Button from '../../components/ui/Button'
import DialectSelect from '../../components/DialectSelect'
import { Checkbox, SelectInput } from '../../components/ui/Field'
import { AdminPage } from '../../components/admin/kit'
import { ErrorState } from '../../components/ui/misc'
import { plural } from '../../lib/format'

const FORMATS = [
  ['pdf', 'PDF, ready to print', 'Two columns, A to Z, with IPA, both meanings, examples and guide words.'],
  ['docx', 'Word, to edit first', 'The same layout with a cover and a back page, so you can add a foreword and acknowledgements.'],
  ['csv', 'Spreadsheet (CSV)', 'One row per word, for Excel or Google Sheets, with links to pictures and recordings.'],
  ['json', 'Data for developers (JSON)', 'Everything in the entry, for other software or research tools.'],
]

export default function Export() {
  const toast = useToast()
  const [params] = useSearchParams()
  const dialects = useFetch(() => api.get('/admin/dialects/'), [])
  const templates = useFetch(() => api.get('/admin/exports/templates/'), [])
  const [dialect, setDialect] = useState(params.get('dialect') || '')
  const [format, setFormat] = useState('pdf')
  const [template, setTemplate] = useState('classic')
  const [images, setImages] = useState(true)
  const [status, setStatus] = useState('published')
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (!dialect && dialects.data?.length) setDialect(dialects.data[0].slug) }, [dialects.data, dialect])
  const selected = dialects.data?.find((d) => d.slug === dialect)
  const book = format === 'pdf' || format === 'docx'

  const run = async () => {
    setBusy(true)
    const withImages = images ? 'true' : 'false'
    const [path, query] = {
      pdf: ['/admin/exports/pdf/', { dialect, template, images: withImages }],
      docx: ['/admin/exports/docx/', { dialect, images: withImages }],
    }[format] || ['/admin/exports/data/', { dialect, format, status }]
    try {
      downloadBlob(await api.download(path, query))
      toast('Your file has been downloaded')
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  return (
    <AdminPage title="Export" help="Turn a dialect into a printed dictionary, or take the data out.">
      {dialects.error && <ErrorState error={dialects.error} onRetry={dialects.reload} />}
      <div className="max-w-2xl space-y-8">
        <section>
          <h2 className="mb-3 text-lg font-semibold">Which dialect?</h2>
          <DialectSelect dialects={dialects.data || []} value={dialect} onChange={setDialect} allowAll={false} aria-label="Dialect" className="h-12" />
          {selected && <p className="mt-2 text-[15px] text-ink-muted">{plural(selected.entry_count, 'published word')}</p>}
        </section>
        <fieldset>
          <legend className="mb-3 font-serif text-lg font-semibold">What do you need?</legend>
          <div className="divide-y divide-line overflow-hidden rounded-xl border border-line-strong">
            {FORMATS.map(([key, name, text]) => (
              <label key={key} className={`flex cursor-pointer gap-3.5 px-4 py-4 ${format === key ? 'bg-forest-50' : 'hover:bg-paper'}`}>
                <input type="radio" name="format" className="mt-1 h-4 w-4 accent-forest-600" checked={format === key} onChange={() => setFormat(key)} />
                <span><span className="block text-base font-medium">{name}</span><span className="block text-[15px] leading-relaxed text-ink-muted">{text}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <section className="flex flex-wrap items-end gap-x-8 gap-y-4">
          {format === 'pdf' && templates.data?.length > 1 && (
            <SelectInput label="Page design" value={template} onChange={(e) => setTemplate(e.target.value)} className="w-64">{templates.data.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}</SelectInput>
          )}
          {book ? <Checkbox label="Include pictures" checked={images} onChange={(e) => setImages(e.target.checked)} /> : (
            <SelectInput label="Which words" value={status} onChange={(e) => setStatus(e.target.value)} className="w-64">
              <option value="published">Published</option><option value="submitted">With reviewers</option><option value="reviewed">With editors</option>
              <option value="approved">Final approval</option><option value="archived">Archived</option><option value="all">All except drafts</option>
            </SelectInput>
          )}
        </section>
        <Button size="lg" onClick={run} loading={busy} disabled={!dialect}>{busy ? 'Preparing the file' : `Download ${{ pdf: 'PDF', docx: 'Word file', csv: 'CSV', json: 'JSON' }[format]}`}</Button>
      </div>
    </AdminPage>
  )
}
